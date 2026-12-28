"use client";

import { useEffect, useState, type ReactNode } from "react";

import { HISTORY_KEY } from "@/components/session/history-writer";
import { LocalSummary } from "@/components/session/runner/local-summary";
import { SessionRunner } from "@/components/session/session-runner";
import { ActionBar, CtaLink, Screen, TopBar } from "@/components/ui/kit";
import type { ExerciseHistory } from "@/lib/data/history";
import {
  liftStateFrom,
  phaseEngineConfig,
  repRangeFor,
  resolveDay,
} from "@/lib/domain/plan";
import { setsForWeek } from "@/lib/engine";
import type { LocalSessionState } from "@/lib/offline/local-session";
import { openOfflineStore } from "@/lib/offline/db";
import { SNAPSHOT_KEY, validateSnapshot, type AthleteSnapshot } from "@/lib/offline/snapshot";
import { getLocalSession } from "@/lib/offline/syncer";

type LoadState =
  | { phase: "loading" }
  | { phase: "missing" }
  | {
      phase: "ready";
      snapshot: AthleteSnapshot;
      local: LocalSessionState;
      history: ExerciseHistory;
    };

/**
 * Mounts the normal SessionRunner from what IndexedDB holds — no server
 * involved. This is how a session opened offline (or resumed after the
 * tab died in a basement gym) keeps running.
 */
export function LocalSessionRunner({ sessionId }: { sessionId: string }) {
  const [state, setState] = useState<LoadState>({ phase: "loading" });

  useEffect(() => {
    void (async () => {
      try {
        const store = openOfflineStore();
        const [snapRaw, local, history] = await Promise.all([
          store.get("snapshot", SNAPSHOT_KEY),
          getLocalSession(sessionId),
          store.get<ExerciseHistory>("snapshot", HISTORY_KEY),
        ]);
        const snapshot = validateSnapshot(snapRaw);
        if (!snapshot || !local) {
          setState({ phase: "missing" });
          return;
        }
        setState({ phase: "ready", snapshot, local, history: history ?? {} });
      } catch {
        setState({ phase: "missing" });
      }
    })();
  }, [sessionId]);

  if (state.phase === "loading") {
    return <ShellNote title="Abriendo la sesión…" />;
  }
  if (state.phase === "missing") {
    return (
      <ShellNote title="No encontramos esta sesión">
        Si la empezaste en otro móvil, ábrelo allí con conexión.
      </ShellNote>
    );
  }

  const { snapshot, local } = state;
  const { config } = snapshot;
  const { phaseId, slotId, dayIndex } = local.key;
  const ctx = {
    ...snapshot.ctx,
    // The session's own exercises, wherever its weekday points by now.
    days: snapshot.ctx.days.map((d) =>
      d.phase_id === phaseId && d.day_index === dayIndex ? { ...d, slot_id: slotId } : d,
    ),
  };
  const phase = ctx.phases.find((p) => p.id === phaseId);
  if (!phase) {
    return (
      <ShellNote title="El plan ha cambiado">
        Lo guardado en este móvil ya no lo tiene. Abre la app con conexión.
      </ShellNote>
    );
  }

  const day = resolveDay(
    {
      ctx,
      config,
      phase,
      week: local.key.week,
      absoluteWeek: local.key.week,
    },
    dayIndex,
  );
  if (day.exercises.length === 0) {
    return <ShellNote title="Este día ya no lleva fuerza" />;
  }

  if (local.status === "done" || local.status === "partial") {
    return <LocalSummary local={local} exercises={day.exercises} />;
  }

  const phaseConfig = phaseEngineConfig(config, phase);
  const basics = ctx.exercises
    .filter((e) => e.slot_id === day.slot?.id && e.is_primary && e.lift_key)
    .sort((a, b) => a.position - b.position)
    .map((row) => {
      const liftRow = ctx.lifts.find((l) => l.key === row.lift_key) ?? null;
      return {
        // The snapshot is the last online render — if it was taken
        // mid-session after a flush, the fold may start one step late.
        // The server replay is the truth either way.
        lift: liftRow ? liftStateFrom(liftRow) : null,
        primary: {
          programExerciseId: row.id,
          liftKey: row.lift_key!,
          repMin: repRangeFor(row, local.key.week, phaseConfig)[0],
          sets: setsForWeek(row.sets, local.key.week, phaseConfig),
        },
      };
    });

  const initialLogs = Object.entries(local.logs).flatMap(([k, entry]) => {
    const [pos, idx] = k.split(":").map(Number);
    const ex = day.exercises.find((e) => e.position === pos);
    if (!ex) return [];
    return [
      {
        programExerciseId: ex.id,
        setIndex: idx,
        reps: entry.timed ? null : entry.value,
        seconds: entry.timed ? entry.value : null,
        weightKg: entry.weightKg,
        rir: entry.rir,
        missedRange: entry.missed,
        loggedAt: entry.loggedAt,
      },
    ];
  });

  return (
    <SessionRunner
      sessionId={sessionId}
      sessionKey={local.key}
      label={day.title}
      exercises={day.exercises}
      initialLogs={initialLogs}
      initialUndone={local.undoneFailures}
      history={state.history}
      retest={day.isRetest}
      replayCtx={{ basics, week: local.key.week, config: phaseConfig }}
      autoRest={ctx.profile.auto_rest_timer}
      sound={ctx.profile.rest_sound}
      vibration={ctx.profile.rest_vibration}
      keepAwake={ctx.profile.keep_screen_awake}
      showPlates={ctx.profile.show_plate_breakdown}
      targetRir={ctx.profile.target_rir}
    />
  );
}

/** Nothing to train from: what is missing, and the way out. */
function ShellNote({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <Screen className="min-h-dvh [--nav:var(--safe-bottom)]">
      <TopBar title="Sesión" href="/" />
      <div className="column flex-1 pt-6">
        <h2 className="text-head">{title}</h2>
        {children ? <p className="mt-3 text-note text-mut">{children}</p> : null}
      </div>
      {children ? (
        <ActionBar>
          <CtaLink href="/">Ir a Hoy</CtaLink>
        </ActionBar>
      ) : null}
    </Screen>
  );
}
