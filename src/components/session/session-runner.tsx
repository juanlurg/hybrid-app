"use client";

import { useRouter } from "next/navigation";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";

import { ExerciseDetails, pastSetsLabel } from "@/components/day/exercise-details";
import { useRestTimer, useWakeLock } from "@/components/session/rest-timer";
import {
  restNotificationsEnabled,
  useSessionNotification,
} from "@/components/session/session-notification";
import { Cta, Screen } from "@/components/ui/kit";
import { Sheet } from "@/components/ui/sheet";
import { setSessionStatus } from "@/lib/actions/session";
import type { ExerciseHistory } from "@/lib/data/history";
import { weightLabelFor, type ResolvedExercise } from "@/lib/domain/plan";
import type { EngineConfig, LiftState } from "@/lib/engine";
import { replayEngine, type ReplayPrimary } from "@/lib/engine/replay";
import {
  createLocalSession,
  mergeServerLogs,
  recordLocalSet,
  removeLocalSet,
  setLocalWeight,
  undoLocalFailure,
  finishLocalSession,
  type LocalSessionState,
} from "@/lib/offline/local-session";
import type { SessionKey } from "@/lib/offline/queue";
import {
  deleteLocalSession,
  enqueueAndFlush,
  enqueueOp,
  flush,
  getLocalSession,
  pendingOps,
  putLocalSession,
} from "@/lib/offline/syncer";

import { AfterSet, missText } from "./runner/after-set";
import { RunnerBand } from "./runner/band";
import { FinishView } from "./runner/finish-view";
import { LocalSummary } from "./runner/local-summary";
import { RestView } from "./runner/rest-view";
import { SetView, type NextLine } from "./runner/set-view";
import { CorrectSet, CountGrid, LeaveSession, SessionList } from "./runner/sheets";
import {
  closedBy,
  countDone,
  exerciseAfter,
  keyOf,
  nextFreeSet,
  stepAfter,
  targetLabel,
  type LogMap,
  type SetEntry,
} from "./runner/steps";

interface LoggedSet {
  programExerciseId: string | null;
  setIndex: number;
  reps: number | null;
  seconds: number | null;
  weightKg: number | null;
  rir: number | null;
  missedRange: boolean;
  loggedAt: string;
}

/** What the client needs to run the regression engine locally. */
export interface ReplayContext {
  /** One per basic of the day, in session order, each with its own lift. */
  basics: Array<{ lift: LiftState | null; primary: ReplayPrimary }>;
  week: number;
  config: EngineConfig;
}

/** A set of this session, by what the queue and the server key it on. */
interface SetRef {
  exercise: ResolvedExercise;
  setIndex: number;
}

type OpenSheet =
  | { kind: "details" }
  | { kind: "count"; logs: boolean }
  | { kind: "correct"; at: SetRef }
  | { kind: "list" }
  | { kind: "leave"; closing: boolean };

/** Taps this soon after the screen changed under the finger do nothing: a
    double "Hecho" must not skip the rest, nor a late "Seguir" log a set. */
const SETTLE_MS = 500;

/**
 * The live session, one thing at a time: a set, the rest after it, or the
 * end. Every write goes to the local queue; nothing here waits for network.
 */
export function SessionRunner({
  sessionId,
  sessionKey,
  label,
  exercises: plan,
  initialLogs,
  initialUndone,
  history,
  retest,
  replayCtx,
  correcting = false,
  savedNote = "",
  autoRest,
  sound,
  vibration,
  keepAwake,
  showPlates,
  targetRir,
}: {
  sessionId: string;
  sessionKey: SessionKey;
  label: string;
  exercises: ResolvedExercise[];
  initialLogs: LoggedSet[];
  /** Failures already undone in earlier flushes of this session. */
  initialUndone: Array<{ position: number; setIndex: number }>;
  /** Earlier sessions of each exercise, newest first. Absent offline. */
  history?: ExerciseHistory;
  /** A re-test week: the basic's last set is worked up to 1 in reserve. */
  retest?: boolean;
  replayCtx: ReplayContext;
  /** Already closed, and open again to put a set right. */
  correcting?: boolean;
  /** The note it was closed with. */
  savedNote?: string;
  autoRest: boolean;
  sound: boolean;
  vibration: boolean;
  keepAwake: boolean;
  showPlates: boolean;
  targetRir: string;
}) {
  const router = useRouter();
  // What the session opened with holds until it closes.
  const [exercises] = useState(plan);
  const [finishing, startFinish] = useTransition();
  const [undone, setUndone] = useState(initialUndone);
  const [note, setNote] = useState(savedNote);
  /** The finished session, when it could only be saved on this device. */
  const [savedHere, setSavedHere] = useState<LocalSessionState | null>(null);

  // Load every GIF of the session up front: the worker keeps them, so the
  // later exercises still show their technique if the gym drops signal.
  useEffect(() => {
    for (const e of exercises) if (e.gif) new window.Image().src = e.gif;
  }, [exercises]);

  const [logs, setLogs] = useState<LogMap>(() => {
    const map: LogMap = {};
    for (const l of initialLogs) {
      const value = l.reps ?? l.seconds;
      if (!l.programExerciseId || value == null) continue;
      map[keyOf(l.programExerciseId, l.setIndex)] = {
        value,
        missed: l.missedRange,
        weightKg: l.weightKg,
        rir: l.rir,
      };
    }
    return map;
  });
  /** Load the athlete moved to with the stepper, per exercise: what the
      next set of it goes on until another set says otherwise. */
  const [weights, setWeights] = useState<Record<string, number>>({});

  const [exercise, setExercise] = useState(
    () => exerciseAfter(exercises, logs, null) ?? exercises[0],
  );
  /** The count the athlete moved "Hecho" to, for the set at hand. */
  const [reps, setReps] = useState<number | null>(null);
  /** The set that opened the pause, and whether its clock has run out. */
  const [pause, setPause] = useState<(SetRef & { over: boolean }) | null>(null);
  /** Looking at an exercise with nothing left to do in it. */
  const [browsing, setBrowsing] = useState(false);

  const totalSets = exercises.reduce((acc, e) => acc + e.sets, 0);
  const totalDone = exercises.reduce((acc, e) => acc + countDone(logs, e), 0);
  const allDone = totalDone >= totalSets;

  // Reopened to be corrected: which set comes first.
  const [sheet, setSheet] = useState<OpenSheet | null>(() =>
    correcting ? { kind: "list" } : null,
  );
  /** Something was written since it opened: a closed session re-grades. */
  const [touched, setTouched] = useState(false);

  const settling = useRef(false);
  function settle() {
    settling.current = true;
    window.setTimeout(() => {
      settling.current = false;
    }, SETTLE_MS);
  }

  /** The persisted mirror of this session — survives a killed tab. */
  const localRef = useRef<LocalSessionState | null>(null);
  /** What this device holds, over what the server already had: a session
      begun on another one is whole here too when there is no signal. */
  async function loadLocal(): Promise<LocalSessionState> {
    return mergeServerLogs(
      (await getLocalSession(sessionId)) ??
        createLocalSession(sessionId, sessionKey, new Date().toISOString()),
      initialLogs.flatMap((l) => {
        const ex = exercises.find((e) => e.id === l.programExerciseId);
        return ex ? [{ ...l, position: ex.position }] : [];
      }),
    );
  }
  async function withLocal(
    mutate: (s: LocalSessionState) => LocalSessionState,
  ): Promise<LocalSessionState> {
    const stored = localRef.current ?? (await loadLocal());
    // The set and its clock are written in the same tap: whoever comes
    // second builds on what the first one left while this one was reading.
    const s = mutate(localRef.current ?? stored);
    localRef.current = s;
    await putLocalSession(s);
    return s;
  }

  /**
   * What each basic's misses changed, computed HERE with the same fold the
   * server runs at flush time. No network between a missed set and the
   * answer. Every basic folds on its own lift.
   */
  const misses = useMemo(() => {
    const byExercise = new Map<string, ReturnType<typeof replayEngine>["events"][number]>();
    for (const { lift, primary } of replayCtx.basics) {
      const basic = exercises.find((e) => e.id === primary.programExerciseId);
      if (!basic) continue;
      const replayLogs = [];
      for (let i = 0; i < basic.sets; i++) {
        const entry = logs[keyOf(basic.id, i)];
        if (!entry) continue;
        replayLogs.push({
          programExerciseId: basic.id,
          position: basic.position,
          setIndex: i,
          reps: basic.effort === "seconds" ? null : entry.value,
          seconds: basic.effort === "seconds" ? entry.value : null,
          // The hold lands on the weight that was actually missed.
          weightKg: entry.weightKg ?? basic.weightKg,
        });
      }
      const live = replayEngine({
        sessionId,
        lift,
        primary,
        logs: replayLogs,
        undone,
        week: replayCtx.week,
        config: replayCtx.config,
      }).events.findLast((e) => !e.undone);
      if (live) byExercise.set(basic.id, live);
    }
    return byExercise;
  }, [exercises, logs, undone, replayCtx, sessionId]);

  // Read once on mount: the toggle lives in Tú, a session apart.
  const [notifEnabled] = useState(() => restNotificationsEnabled());
  const notif = useSessionNotification({ enabled: notifEnabled, vibration });

  const { rest, flash, start, stop, extend, resume } = useRestTimer({
    sound,
    vibration,
    // Persist the deadline: a reload mid-rest keeps counting.
    onChange: (snapshot) => void withLocal((s) => ({ ...s, rest: snapshot })),
    onExpire: () => {
      notif.showExpired();
      // Looking at another exercise: nothing moves under the finger.
      if (!browsing) settle();
      setPause((p) => p && { ...p, over: true });
    },
  });
  useWakeLock(keepAwake);

  /* Restore what only this device knows: unflushed sets, undos and the
     rest deadline survive a killed tab. Local entries win over server. */
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const local = await loadLocal();
      if (cancelled) return;
      localRef.current ??= local;
      const at = (k: string): SetRef | null => {
        const [position, setIndex] = k.split(":").map(Number);
        const ex = exercises.find((e) => e.position === position);
        return ex ? { exercise: ex, setIndex } : null;
      };

      const next = { ...logs };
      for (const [k, entry] of Object.entries(local.logs)) {
        const set = at(k);
        if (!set) continue;
        next[keyOf(set.exercise.id, set.setIndex)] = {
          value: entry.value,
          missed: entry.missed,
          weightKg: entry.weightKg,
          rir: entry.rir,
        };
      }
      // Unlogged sets whose delete has not flushed yet: the server-
      // seeded row must not resurrect them.
      for (const k of local.removed ?? []) {
        const set = at(k);
        if (set) delete next[keyOf(set.exercise.id, set.setIndex)];
      }
      setLogs(next);
      if (local.undoneFailures.length) {
        setUndone((prev) => {
          const seen = new Set(prev.map((u) => `${u.position}:${u.setIndex}`));
          return [
            ...prev,
            ...local.undoneFailures.filter(
              (u) => !seen.has(`${u.position}:${u.setIndex}`),
            ),
          ];
        });
      }
      if (local.weights) {
        // Stepper overrides made before any set — position → exercise.
        setWeights((prev) => {
          const merged = { ...prev };
          for (const [pos, kg] of Object.entries(local.weights ?? {})) {
            const ex = exercises.find((e) => e.position === Number(pos));
            if (ex && !(ex.id in merged)) merged[ex.id] = kg;
          }
          return merged;
        });
      }

      if (correcting) return;
      // Back where the last set left it: its clock, or what it still asks.
      const [lastKey] =
        Object.entries(local.logs).toSorted(([, a], [, b]) =>
          b.loggedAt.localeCompare(a.loggedAt),
        )[0] ?? [];
      const last = lastKey ? at(lastKey) : null;
      if (!last) return;
      const step = stepAfter(exercises, next, last.exercise);
      if (step) setExercise(step.exercise);
      const resting = local.rest != null && local.rest.deadlineEpochMs > Date.now();
      if (resting) resume(local.rest!);
      const asking = closedBy(exercises, next, last).some(
        (e) => next[keyOf(e.id, last.setIndex)].rir == null,
      );
      if (resting || asking || !step) {
        setPause({ ...last, over: !resting && autoRest });
      }
    })();
    return () => {
      cancelled = true;
    };
    // Mount-only: the restore reads a device-local mirror once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId]);

  /**
   * The load the next set of an exercise goes on: the stepper's, else the
   * last one the athlete actually moved, else what the plan prescribes.
   */
  function weightAt(ex: ResolvedExercise): number | null {
    if (ex.id in weights) return weights[ex.id];
    for (let i = ex.sets - 1; i >= 0; i--) {
      const entry = logs[keyOf(ex.id, i)];
      if (entry) return entry.weightKg;
    }
    return ex.weightKg;
  }

  // The quiet between-rests card when the app goes to the background.
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden" && !rest) {
        notif.showProgress(exercise.name, totalDone, totalSets);
      }
    };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [rest, exercise.name, totalDone, totalSets, notif]);

  /**
   * The one way a set is written, first time or corrected: the queue op and
   * the server upsert share the same natural key, so an overwrite flows
   * through the idempotent path a first write does. Local-first: it lands
   * instantly and survives a killed tab.
   */
  function writeSet({ exercise: ex, setIndex }: SetRef, entry: SetEntry) {
    setLogs((prev) => ({ ...prev, [keyOf(ex.id, setIndex)]: entry }));
    setTouched(true);
    const timed = ex.effort === "seconds";
    const loggedAt = new Date().toISOString();
    void (async () => {
      await withLocal((s) =>
        recordLocalSet(s, {
          position: ex.position,
          setIndex,
          ...entry,
          timed,
          // The restore reads the last set off these, and correcting an
          // old one does not make it the last.
          loggedAt: s.logs[`${ex.position}:${setIndex}`]?.loggedAt ?? loggedAt,
        }),
      );
      await enqueueAndFlush({
        kind: "set_log",
        localSessionId: sessionId,
        programExerciseId: ex.id,
        liftKey: ex.liftKey,
        exerciseName: ex.name,
        position: ex.position,
        setIndex,
        reps: timed ? null : entry.value,
        seconds: timed ? entry.value : null,
        rir: entry.rir,
        weightKg: entry.weightKg,
        loggedAt,
      });
    })();
  }

  const setIndex = nextFreeSet(logs, exercise);
  const weightKg = weightAt(exercise);

  /** Runs inside the tap: the clock has to start there or iOS plays no beep. */
  function logSet(value: number) {
    const entry: SetEntry = {
      value,
      missed: value < exercise.repMin,
      weightKg,
      rir: null,
    };
    const at = { exercise, setIndex };
    writeSet(at, entry);
    // What you just moved is what the next set starts from.
    if (weightKg != null) setWeights((prev) => ({ ...prev, [exercise.id]: weightKg }));
    setReps(null);
    setSheet(null);
    settle();

    const step = stepAfter(
      exercises,
      { ...logs, [keyOf(exercise.id, setIndex)]: entry },
      exercise,
    );
    if (step) setExercise(step.exercise);
    setBrowsing(false);
    setPause(!step || step.rest ? { ...at, over: false } : null);
    if (step?.rest && autoRest) {
      start(exercise.restSeconds, `${exercise.name} · serie ${setIndex + 1}`);
      notif.showRest(
        exercise.name,
        setIndex + 1,
        exercise.sets,
        exercise.restSeconds,
      );
    } else if (rest) {
      stop();
    }
  }

  function endPause() {
    if (rest) {
      stop();
      notif.dismissRest(exercise.name, totalDone, totalSets);
    }
    settle();
    setPause(null);
  }

  function moveWeight(kg: number) {
    if (kg === weightKg) return;
    // Persisted, so a killed tab before the first set still remembers it.
    setWeights((prev) => ({ ...prev, [exercise.id]: kg }));
    void withLocal((s) => setLocalWeight(s, exercise.position, kg));
  }

  /**
   * Unmark a set: the mis-tap stops counting as done. The op shares the
   * set_log key, so exactly one of {log, unlog} per set ever flushes;
   * server-side the row is deleted and the replay heals the engine.
   */
  function unlogSet({ exercise: ex, setIndex: index }: SetRef) {
    setLogs((prev) => {
      const next = { ...prev };
      delete next[keyOf(ex.id, index)];
      return next;
    });
    setTouched(true);
    setSheet(null);
    // Back on the set that is missing now.
    if (pause) endPause();
    setBrowsing(false);
    setExercise(ex);
    setReps(null);
    void (async () => {
      await withLocal((s) => removeLocalSet(s, ex.position, index));
      await enqueueAndFlush({
        kind: "set_unlog",
        localSessionId: sessionId,
        position: ex.position,
        setIndex: index,
      });
    })();
  }

  function undoMiss(ex: ResolvedExercise) {
    const target = misses.get(ex.id)?.sourceSet;
    if (!target) return;
    setUndone((prev) => [...prev, target]);
    setTouched(true);
    void (async () => {
      await withLocal((s) =>
        undoLocalFailure(s, target.position, target.setIndex),
      );
      await enqueueAndFlush({
        kind: "engine_undo",
        localSessionId: sessionId,
        position: target.position,
        setIndex: target.setIndex,
      });
    })();
  }

  function jumpTo(ex: ResolvedExercise) {
    setExercise(ex);
    setReps(null);
    setSheet(null);
    // Nothing left in it: it is there to be looked at, not to come next. A
    // rest goes on behind it.
    setBrowsing(countDone(logs, ex) >= ex.sets);
  }

  /** Out of a session opened only to look: with nothing in it, the day goes
      back to how it was. With no signal it stays open, and says so. */
  function leaveEmpty() {
    startFinish(async () => {
      try {
        await flush();
        // Its own start still queued would open the day again.
        if ((await pendingOps()) === 0) {
          const res = await setSessionStatus({
            ...sessionKey,
            sessionType: "strength",
            status: "planned",
          });
          if (res.ok) await deleteLocalSession(sessionId);
        }
      } catch {
        // Offline: "Seguir sesión" is still there when it comes back.
      }
      router.push("/");
    });
  }

  function finish() {
    notif.clear();
    if (correcting && !touched && note === savedNote) {
      router.replace(`/sesion/${sessionId}/resumen`);
      return;
    }
    startFinish(async () => {
      const finishedAt = new Date().toISOString();
      const local = await withLocal((s) =>
        finishLocalSession(s, finishedAt, totalSets),
      );
      await enqueueOp({
        kind: "session_finish",
        localSessionId: sessionId,
        finishedAt,
        notes: note === savedNote ? null : note.trim(),
      });
      const res = await flush();
      const landed = res?.results?.find(
        (r) =>
          r.localSessionId === sessionId ||
          r.canonicalSessionId === sessionId,
      );
      if (landed) {
        router.replace(`/sesion/${landed.canonicalSessionId}/resumen`);
        return;
      }
      // No network: the session is safe on this device and in the queue.
      setSavedHere(local);
    });
  }

  /**
   * What one tap on "Hecho" logs, before − / + move it. Never the top of
   * the range by default: all sets at the top is exactly what bumps an
   * accessory, so the laziest tap must not be the one that moves a load.
   * A set follows whatever the athlete last logged on this exercise today,
   * unless that one fell short: the target is what the next one goes for.
   * The first set starts from the same one the last time, when today's load
   * is no heavier — and from the range minimum otherwise. Max-rep sets have
   * no default: the number is the point.
   */
  const defaultReps = (() => {
    if (exercise.effort === "amrap") return null;
    for (const i of [
      ...Array.from({ length: setIndex }, (_, n) => setIndex - 1 - n),
      ...Array.from({ length: exercise.sets - setIndex }, (_, n) => exercise.sets - 1 - n),
    ]) {
      const entry = logs[keyOf(exercise.id, i)];
      if (entry) return Math.max(exercise.repMin, entry.value);
    }
    const last = history?.[exercise.id]?.[0]?.sets[setIndex];
    if (
      last?.value != null &&
      (weightKg == null || last.weightKg == null || weightKg <= last.weightKg)
    ) {
      const below = exercise.effort === "seconds" ? 5 : 1;
      const ceiling =
        exercise.repMax > exercise.repMin
          ? exercise.repMax - below
          : exercise.repMax;
      return Math.max(exercise.repMin, Math.min(last.value, ceiling));
    }
    return exercise.repMin;
  })();
  const count = reps ?? defaultReps;

  /* ── what the pause has to say ─────────────────────────────── */

  // The last set of an exercise is where the reserve says something. A
  // superset closes several exercises in one round, so they queue up.
  const closed = pause ? closedBy(exercises, logs, pause) : [];
  const rirOf = (e: ResolvedExercise) => logs[keyOf(e.id, e.sets - 1)].rir;
  const unanswered = closed.find((e) => rirOf(e) == null);
  const asked = unanswered ?? closed.at(-1);
  const pauseMiss = pause ? misses.get(pause.exercise.id) : undefined;
  const freshMiss =
    pause && pauseMiss?.sourceSet.setIndex === pause.setIndex ? pauseMiss : null;

  const view = browsing
    ? "set"
    : allDone
      ? "finish"
      : pause && (rest || unanswered || (freshMiss && !pause.over))
        ? "rest"
        : "set";

  const pausedEntry = pause && logs[keyOf(pause.exercise.id, pause.setIndex)];
  const afterSet =
    pause && pausedEntry ? (
      <AfterSet
        exercise={pause.exercise}
        setIndex={pause.setIndex}
        entry={pausedEntry}
        miss={freshMiss?.outcome ?? null}
        ask={asked ? { exercise: asked, rir: rirOf(asked) } : null}
        config={replayCtx.config}
        onCorrect={() => setSheet({ kind: "correct", at: pause })}
        onUndo={() => undoMiss(pause.exercise)}
        onRir={(rir) => {
          if (!asked) return;
          const at = { exercise: asked, setIndex: asked.sets - 1 };
          writeSet(at, { ...logs[keyOf(asked.id, at.setIndex)], rir });
        }}
      />
    ) : null;

  /* ── what the set has to say ───────────────────────────────── */

  const miss = misses.get(exercise.id);
  // A belt left off was logged as 0 kg; it reads as reps alone.
  const past = (history?.[exercise.id] ?? []).map((p) => ({
    ...p,
    sets: p.sets.map((s) => ({ ...s, weightKg: s.weightKg || null })),
  }));
  const lastTime =
    past.length > 0
      ? {
          text: `La última vez ${pastSetsLabel(past[0], exercise.effort === "seconds")}`,
        }
      : null;
  const onRetest = retest && exercise.isPrimary && setIndex < exercise.sets;
  const line =
    // What this very set is for. A miss before it was told, with its undo,
    // in the rest.
    onRetest && setIndex === exercise.sets - 1
      ? { text: "Re-test: sube el peso hasta que te quede 1 en reserva", strong: true }
      : miss
        ? { text: missText(miss.outcome), strong: true, onUndo: () => undoMiss(exercise) }
        : setIndex >= exercise.sets
          ? lastTime
          : onRetest
            ? { text: "Re-test de RM en la última serie", strong: true }
            : exercise.effort === "amrap"
              ? { text: "Máximas reps, sin llegar al fallo", strong: true }
              : exercise.breakdown?.isDeload || exercise.sets < exercise.plannedSets
                ? {
                    text: exercise.breakdown?.isDeload
                      ? "Descarga: menos series y menos peso"
                      : "Descarga: menos series",
                    strong: true,
                  }
                : exercise.breakdown?.isHeld
                  ? { text: "Peso congelado hasta completar las series", strong: true }
                  : lastTime;

  const upcoming = (e: ResolvedExercise, target: string) => {
    const kg = weightAt(e);
    return e.loadMode === "bodyweight" || kg === 0
      ? target
      : `${target} · ${weightLabelFor(e.loadMode, kg)}`;
  };
  const nextLines: NextLine[] = (() => {
    const beyond = exerciseAfter(exercises, logs, exercise);
    const then = beyond && { name: beyond.name, detail: upcoming(beyond, beyond.schemeLabel) };
    const after =
      setIndex < exercise.sets
        ? {
            ...logs,
            [keyOf(exercise.id, setIndex)]: {
              value: 0,
              missed: false,
              weightKg,
              rir: null,
            },
          }
        : logs;
    const step = stepAfter(exercises, after, exercise);
    // The tap leaves this exercise and its superset, or ends the session.
    if (!step || step.exercise === beyond) {
      return [
        { when: "Luego", ...(then ?? { name: "Terminas la sesión" }) },
      ];
    }
    return [
      {
        when: step.rest ? "Luego" : "Seguido",
        ...(step.exercise === exercise
          ? { name: `Serie ${nextFreeSet(after, exercise) + 1} de ${exercise.sets}` }
          : {
              name: step.exercise.name,
              detail: upcoming(step.exercise, targetLabel(step.exercise)),
            }),
      },
      { when: "Después", ...(then ?? { name: "Terminas la sesión" }) },
    ];
  })();

  if (savedHere) return <LocalSummary local={savedHere} exercises={exercises} />;

  const finishLabel = correcting ? "Guardar cambios" : "Terminar sesión";
  const panel: { title: string; body: ReactNode; footer?: ReactNode } | null = (() => {
    switch (sheet?.kind) {
      case "details":
        return {
          title: exercise.name,
          body: (
            <ExerciseDetails
              exercise={exercise}
              past={past}
              targetRir={targetRir}
            />
          ),
        };
      case "count":
        return {
          title:
            exercise.effort === "seconds" ? "¿Cuántos segundos?" : "¿Cuántas reps?",
          body: (
            <CountGrid
              exercise={exercise}
              value={count}
              onPick={(n) => {
                if (sheet.logs) return logSet(n);
                setReps(n);
                setSheet(null);
              }}
            />
          ),
        };
      case "correct": {
        const { at } = sheet;
        return {
          title: `${at.exercise.name}, serie ${at.setIndex + 1}`,
          body: (
            <CorrectSet
              exercise={at.exercise}
              entry={logs[keyOf(at.exercise.id, at.setIndex)]}
              config={replayCtx.config}
              onSave={(entry) => {
                // Fixes THAT set: the next one's load stays where it was.
                writeSet(at, entry);
                setSheet(null);
              }}
              onDelete={() => unlogSet(at)}
            />
          ),
        };
      }
      case "list":
        return {
          title: label,
          body: (
            <SessionList
              exercises={exercises}
              logs={logs}
              current={view === "finish" ? null : exercise}
              weightAt={weightAt}
              onJump={jumpTo}
            />
          ),
          footer: (
            <Cta
              tone={allDone || correcting ? "main" : "quiet"}
              className="flex-1"
              disabled={finishing}
              onClick={() =>
                allDone || correcting
                  ? finish()
                  : setSheet({ kind: "leave", closing: true })
              }
            >
              {finishing ? "Guardando…" : finishLabel}
            </Cta>
          ),
        };
      case "leave":
        return {
          title: sheet.closing ? "Terminar antes" : "¿Lo dejas aquí?",
          body: (
            <LeaveSession
              done={totalDone}
              total={totalSets}
              closing={sheet.closing}
              note={note}
              onNote={setNote}
              pending={finishing}
              onPause={() => router.push("/")}
              onClosing={
                allDone ? finish : () => setSheet({ kind: "leave", closing: true })
              }
              onFinish={finish}
            />
          ),
        };
      default:
        return null;
    }
  })();

  return (
    <Screen kind="strength" className="h-dvh flex-none overflow-hidden">
      <RunnerBand
        exercises={exercises}
        logs={logs}
        onLeave={() =>
          correcting
            ? finish()
            : totalDone === 0
              ? leaveEmpty()
              : setSheet({ kind: "leave", closing: false })
        }
        onList={() => setSheet({ kind: "list" })}
      />

      <div
        className="flex min-h-0 flex-1 flex-col"
        onClickCapture={(e) => {
          if (settling.current) e.stopPropagation();
        }}
      >
        {view === "finish" ? (
          <FinishView
            sets={totalDone}
            note={note}
            onNote={setNote}
            pending={finishing}
            finishLabel={finishLabel}
            onCorrect={() => setSheet({ kind: "list" })}
            onFinish={finish}
          >
            {afterSet}
          </FinishView>
        ) : view === "rest" ? (
          <RestView
            rest={rest}
            over={pause!.over}
            next={exercise}
            nextSet={setIndex + 1}
            changes={exercise !== pause!.exercise}
            weightKg={weightKg}
            config={replayCtx.config}
            showPlates={showPlates}
            onExtend={() => {
              extend(30);
              notif.extendRest(rest!.left + 30);
            }}
            onContinue={endPause}
          >
            {afterSet}
          </RestView>
        ) : (
          <SetView
            key={exercise.id}
            exercise={exercise}
            logs={logs}
            setIndex={setIndex}
            weightKg={weightKg}
            reps={count}
            targetRir={targetRir}
            config={replayCtx.config}
            showPlates={showPlates}
            correcting={correcting}
            line={line}
            // Nothing comes after a set that is only being put right.
            next={correcting && allDone ? [] : nextLines}
            onDetails={() => setSheet({ kind: "details" })}
            onCorrect={(i) => setSheet({ kind: "correct", at: { exercise, setIndex: i } })}
            onWeight={moveWeight}
            onReps={setReps}
            onPickReps={() => setSheet({ kind: "count", logs: false })}
            onDone={() => {
              if (setIndex >= exercise.sets) {
                setBrowsing(false);
                // From a rest, back to it and to what it was leading to.
                const from = pause?.exercise ?? exercise;
                setExercise(stepAfter(exercises, logs, from)?.exercise ?? exercise);
              } else if (count == null) {
                setSheet({ kind: "count", logs: true });
              } else {
                logSet(count);
              }
            }}
          />
        )}
      </div>

      {/* One dialog for all of them: a sheet that closes itself as another
          opens would take the new one with it. */}
      <Sheet
        open={sheet != null}
        onClose={() => setSheet(null)}
        title={panel?.title}
        footer={panel?.footer}
      >
        {panel?.body}
      </Sheet>

      {flash ? (
        <div
          aria-hidden
          className="animate-flash pointer-events-none fixed inset-0 z-30 bg-fig"
        />
      ) : null}
    </Screen>
  );
}
