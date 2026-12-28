"use client";

import { Check } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

import { ExerciseDetails } from "@/components/day/exercise-details";
import { HISTORY_KEY } from "@/components/session/history-writer";
import { LocalSessionRunner } from "@/components/session/local-session-runner";
import {
  ActionBar,
  Cta,
  Figure,
  List,
  Note,
  Row,
  Screen,
  Title,
  TopBar,
  type Kind,
} from "@/components/ui/kit";
import { SheetButton } from "@/components/ui/sheet";
import { cn } from "@/lib/cn";
import type { ExerciseHistory } from "@/lib/data/history";
import {
  daysBetween,
  formatDayFull,
  formatDayShort,
  placeDate,
  todayIso,
} from "@/lib/domain/calendar";
import {
  asTrained,
  groupSupersets,
  phaseSpans,
  resolveDay,
  type ResolvedDay,
  type ResolvedExercise,
} from "@/lib/domain/plan";
import { formatWeight } from "@/lib/engine";
import { createLocalSession, type LocalSessionState } from "@/lib/offline/local-session";
import { openOfflineStore } from "@/lib/offline/db";
import {
  SNAPSHOT_KEY,
  validateSnapshot,
  type AthleteSnapshot,
} from "@/lib/offline/snapshot";
import {
  allLocalSessions,
  attachSyncTriggers,
  deleteLocalSession,
  enqueueOp,
  putLocalSession,
} from "@/lib/offline/syncer";

type ShellState =
  | { phase: "loading" }
  | { phase: "empty" }
  | {
      phase: "ready";
      snapshot: AthleteSnapshot;
      today: ResolvedDay | null;
      history: ExerciseHistory;
      /** Today's session on this device, open or already closed. */
      session: LocalSessionState | null;
      stale: boolean;
    };

/**
 * What the athlete sees in a basement gym: today's session resolved
 * from the snapshot, and the runner over the local queue. Nothing here
 * touches the network; the syncer flushes when it returns.
 */
export function OfflineShell() {
  const [state, setState] = useState<ShellState>({ phase: "loading" });
  const [runningId, setRunningId] = useState<string | null>(null);

  useEffect(() => {
    attachSyncTriggers();
    void (async () => {
      try {
        const store = openOfflineStore();
        const snapshot = validateSnapshot(
          await store.get("snapshot", SNAPSHOT_KEY),
        );
        if (!snapshot) {
          setState({ phase: "empty" });
          return;
        }
        const { ctx, config } = snapshot;
        const placement = placeDate(phaseSpans(ctx.phases), todayIso());
        const phase = placement
          ? (ctx.phases.find((p) => p.id === placement.phase.id) ?? null)
          : null;
        const opts = placement &&
          phase && {
            ctx,
            config,
            phase,
            week: placement.week,
            absoluteWeek: placement.absoluteWeek,
          };
        const today = opts
          ? resolveDay(
              { ...opts, ctx: asTrained(opts, snapshot.lived ?? []) },
              placement.dayIndex,
            )
          : null;

        // Resume only a session from today (±1 day for a workout that
        // crossed midnight) — an abandoned one from weeks ago must not
        // shadow today's start button forever. Anything older is pruned,
        // but NEVER while its ops still sit in the queue: the local
        // session holds the key the flush hydrates envelopes with.
        const todayDate = todayIso();
        const sessions = await allLocalSessions();
        const queued = await store.getAll<{
          op: { localSessionId?: string };
        }>("queue");
        const withQueuedOps = new Set(
          queued
            .map((r) => r.value.op.localSessionId)
            .filter((id): id is string => Boolean(id)),
        );
        for (const s of sessions) {
          if (
            s.status === "in_progress" &&
            !withQueuedOps.has(s.localSessionId) &&
            daysBetween(s.key.scheduledOn, todayDate) > 2
          ) {
            await deleteLocalSession(s.localSessionId);
          }
        }
        const latest = sessions.toSorted((a, b) =>
          b.startedAt.localeCompare(a.startedAt),
        );
        const mine =
          latest.find(
            (s) =>
              s.status === "in_progress" &&
              Math.abs(daysBetween(s.key.scheduledOn, todayDate)) <= 1,
          ) ??
          // Closed here with no signal: starting it again would only open
          // the same day twice.
          latest.find(
            (s) =>
              s.status !== "in_progress" &&
              (s.key.scheduledOn === todayDate || s.key.scheduledOn === today?.date),
          );

        setState({
          phase: "ready",
          snapshot,
          today,
          history:
            (await store.get<ExerciseHistory>("snapshot", HISTORY_KEY)) ?? {},
          session: mine ?? null,
          stale:
            Date.now() - new Date(snapshot.savedAt).getTime() >
            24 * 3600 * 1000,
        });
      } catch {
        setState({ phase: "empty" });
      }
    })();
  }, []);

  if (runningId) {
    return <LocalSessionRunner sessionId={runningId} />;
  }

  if (state.phase === "loading") return <Frame />;
  if (state.phase === "empty") {
    return (
      <Frame>
        <div className="column flex-1 pt-6">
          <h2 className="text-head">Aquí todavía no hay nada guardado</h2>
          <p className="mt-3 text-note text-mut">
            Abre la app una vez con conexión y el plan queda en este móvil.
          </p>
        </div>
      </Frame>
    );
  }

  const { snapshot, today, history, session, stale } = state;

  const startsOn = snapshot.ctx.program.starts_on;
  /** Asked at the time of use: this tab may have been open since yesterday. */
  const outOfSeason = () =>
    placeDate(phaseSpans(snapshot.ctx.phases), todayIso())?.date !== todayIso();

  async function startToday() {
    if (!today?.slot) return;
    const localId = crypto.randomUUID();
    const startedAt = new Date().toISOString();
    // Out of season, placeDate clamps and `today.date` is a plan date the
    // athlete is not living: the session files under the real day and the
    // plan stays unmarked. IN season, the plan date stands even if this
    // tab was mounted yesterday — starting the shown day late is the
    // within-week catch-up, not a mis-filed session.
    const key = {
      phaseId: today.phaseId,
      slotId: today.slot.id,
      scheduledOn: outOfSeason() ? todayIso() : today.date,
      week: today.week,
      dayIndex: today.dayIndex,
      sessionType: today.sessionType,
      title: today.title,
    };
    await putLocalSession(createLocalSession(localId, key, startedAt));
    await enqueueOp({
      kind: "session_start",
      localSessionId: localId,
      key,
      startedAt,
    });
    setRunningId(localId);
  }

  const closed = session != null && session.status !== "in_progress";
  const trains = today?.group === "strength" && today.exercises.length > 0;
  const minutes = today && today.estimatedMinutes > 0 ? ` · ${today.estimatedMinutes}′` : "";

  return (
    <Frame kind={today?.group}>
      <div className="column flex-1 pb-4">
        {today ? (
          <Title
            over={`${formatDayFull(today.date)}${closed ? "" : minutes}`}
            under={
              closed ? (
                <span className="flex items-center gap-2 text-name text-on">
                  <Check aria-hidden size={22} strokeWidth={3.5} />
                  {session.status === "done" ? "Hecha" : "Hecha en parte"}
                </span>
              ) : null
            }
          >
            {today.group === "mobility" ? "Movilidad" : today.title}
          </Title>
        ) : (
          <Title>Sin plan</Title>
        )}
        {session ? null : outOfSeason() ? (
          <Note
            className="mt-5"
            title={
              todayIso() < startsOn
                ? `El plan empieza el ${formatDayShort(startsOn)}`
                : "El plan ha terminado"
            }
          >
            Lo que entrenes hoy va a tu historial, sin marcar el plan.
          </Note>
        ) : stale ? (
          <Note
            className="mt-5"
            title={`Plan del ${formatDayShort(snapshot.savedAt.slice(0, 10))}`}
          >
            Es lo último que se guardó en este móvil.
          </Note>
        ) : null}

        {trains ? (
          <OfflineStrength
            exercises={today.exercises}
            history={history}
            targetRir={snapshot.ctx.profile.target_rir}
            showPlates={snapshot.ctx.profile.show_plate_breakdown}
          />
        ) : today && today.runBlocks.length > 0 ? (
          <List className="mt-4">
            {today.runBlocks.map((b, i) => (
              <Row key={i} title={b.title} sub={b.hr || b.note} value={b.duration} />
            ))}
          </List>
        ) : null}
        {today && !trains && today.group !== "rest" ? (
          <p className="mt-4 text-note text-mut">
            Hazla igual y márcala cuando vuelva la red.
          </p>
        ) : null}
      </div>

      {session ? (
        <ActionBar>
          <Cta onClick={() => setRunningId(session.localSessionId)}>
            {closed ? "Ver lo que hiciste" : "Seguir sesión"}
          </Cta>
        </ActionBar>
      ) : trains ? (
        <ActionBar>
          <Cta onClick={() => void startToday()}>Empezar</Cta>
        </ActionBar>
      ) : null}
    </Frame>
  );
}

/** The band says why this is not the usual screen; the field stays the day's. */
function Frame({ kind = "paper", children }: { kind?: Kind; children?: ReactNode }) {
  return (
    <Screen kind={kind} className="min-h-dvh [--nav:var(--safe-bottom)]">
      <TopBar title="Sin conexión" />
      {children}
    </Screen>
  );
}

/** `StrengthDay` with what the device holds: same rows, same sheets. */
function OfflineStrength({
  exercises,
  history,
  targetRir,
  showPlates,
}: {
  exercises: ResolvedExercise[];
  history: ExerciseHistory;
  targetRir: string;
  showPlates: boolean;
}) {
  const details = (e: ResolvedExercise) => (
    <ExerciseDetails
      exercise={e}
      past={history[e.id]}
      targetRir={targetRir}
      showPlates={showPlates}
    />
  );
  return (
    <>
      <div className="mt-3">
        {exercises
          .filter((e) => e.isPrimary)
          .map((e) => (
            <SheetButton
              key={e.id}
              title={e.name}
              className="flex min-h-[68px] w-full items-center justify-between gap-3 py-1 text-left"
              label={
                <>
                  <span className="min-w-0">
                    <span className="block text-lead">{e.name}</span>
                    <span className="num mt-0.5 block text-note text-mut">
                      {e.schemeLabel}
                      {e.breakdown?.isHeld ? " · peso congelado" : ""}
                    </span>
                  </span>
                  {e.weightKg == null ? (
                    <span className="flex-none text-name">{e.weightLabel}</span>
                  ) : (
                    <Figure value={formatWeight(e.weightKg)} unit="kg" className="flex-none" />
                  )}
                </>
              }
            >
              {details(e)}
            </SheetButton>
          ))}
      </div>
      <div className="mt-2">
        {groupSupersets(exercises.filter((e) => !e.isPrimary), (e) => e.supersetGroup).map((group) => (
          <div
            key={group[0].id}
            className={cn(
              group.length > 1 &&
                "relative before:absolute before:inset-y-2.5 before:-left-3 before:w-[5px] before:rounded-full before:bg-fig",
            )}
          >
            {group.length > 1 ? (
              <span className="sr-only">Sin descanso entre estos ejercicios:</span>
            ) : null}
            {group.map((e) => (
              <SheetButton
                key={e.id}
                title={e.name}
                className="grid min-h-12 w-full grid-cols-[1fr_auto_auto] items-center gap-3 py-1 text-left"
                label={
                  <>
                    <span className="text-[18px] leading-tight font-semibold">{e.name}</span>
                    <span className="num text-note whitespace-nowrap text-mut">
                      {e.schemeLabel}
                    </span>
                    <span className="num min-w-[74px] text-right text-[18px] font-extrabold whitespace-nowrap">
                      {e.weightLabel}
                    </span>
                  </>
                }
              >
                {details(e)}
              </SheetButton>
            ))}
          </div>
        ))}
      </div>
    </>
  );
}
