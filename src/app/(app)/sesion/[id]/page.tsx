import { notFound, redirect } from "next/navigation";

import { LocalSessionRunner } from "@/components/session/local-session-runner";
import { requireAthlete } from "@/lib/data/athlete";
import { loadExerciseHistory } from "@/lib/data/history";
import {
  liftStateFrom,
  phaseEngineConfig,
  repRangeFor,
  resolveDay,
} from "@/lib/domain/plan";
import {
  parsePreviousLiftState,
  preSessionLiftState,
} from "@/lib/engine/replay";
import { setsForWeek, type LiftState } from "@/lib/engine";
import { createClient } from "@/lib/supabase/server";
import { placeDate } from "@/lib/domain/calendar";
import { phaseSpans } from "@/lib/domain/plan";
import { SessionRunner } from "@/components/session/session-runner";

export default async function SessionPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ corregir?: string | string[] }>;
}) {
  const { id } = await params;
  const { corregir } = await searchParams;
  const athlete = await requireAthlete();
  const supabase = await createClient();

  const [{ data: session }, { data: logs }] = await Promise.all([
    supabase
      .from("sessions")
      .select("*")
      .eq("id", id)
      .eq("user_id", athlete.userId)
      .maybeSingle(),
    supabase.from("set_logs").select("*").eq("session_id", id),
  ]);

  // Not in the database yet: a session started offline whose flush has
  // not landed. The device that opened it holds it in IndexedDB.
  if (!session) return <LocalSessionRunner sessionId={id} />;
  // A closed session normally lives at its resumen; ?corregir reopens
  // the runner on the same idempotent ops — finishing re-grades it.
  if (
    (session.status === "done" || session.status === "partial") &&
    corregir == null
  ) {
    redirect(`/sesion/${id}/resumen`);
  }

  const phase = athlete.ctx.phases.find((p) => p.id === session.phase_id);
  if (!phase) notFound();

  const placement = placeDate(phaseSpans(athlete.ctx.phases), session.scheduled_on);
  const absoluteWeek = placement?.absoluteWeek ?? session.week;

  const day = resolveDay(
    {
      ctx: athlete.ctx,
      config: athlete.config,
      phase,
      week: session.week,
      absoluteWeek,
    },
    session.day_index,
  );

  if (day.exercises.length === 0) redirect("/");

  const history = await loadExerciseHistory(
    supabase,
    athlete.userId,
    athlete.ctx.exercises,
    day.exercises.map((e) => e.id),
    id,
  );

  /* ── what the client engine needs to run the fold locally ──── */
  const phaseConfig = phaseEngineConfig(athlete.config, phase);
  const primaryRows = athlete.ctx.exercises
    .filter((e) => e.slot_id === day.slot?.id && e.is_primary && e.lift_key)
    .sort((a, b) => a.position - b.position);

  // The fold must start from each lift as it was BEFORE this session:
  // events already flushed for it carry that state in their payload.
  const { data: events } = await supabase
    .from("engine_events")
    .select("lift_id, dedup_key, created_at, reverted_at, kind, payload")
    .eq("session_id", id);
  const initialUndone: Array<{ position: number; setIndex: number }> = [];
  const basics = primaryRows.map((row) => {
    const liftRow =
      athlete.ctx.lifts.find((l) => l.key === row.lift_key) ?? null;
    const liftEvents = (events ?? []).filter(
      (e) => liftRow != null && e.lift_id === liftRow.id,
    );
    const failEvents = liftEvents.filter(
      (e) =>
        (e.kind === "fail_hold" || e.kind === "fail_penalty") && e.dedup_key,
    );
    // Clean releases rewind too — same rule as the sync route: without
    // their `previous`, correcting a clean session would fold from the
    // already-released state.
    const rewindEvents = liftEvents.filter(
      (e) =>
        (e.kind === "fail_hold" ||
          e.kind === "fail_penalty" ||
          e.kind === "clean_reset") &&
        e.dedup_key,
    );
    for (const e of failEvents) {
      if (!e.reverted_at || !e.dedup_key) continue;
      // System stale-reverts are not athlete undos — same rule as sync.
      if (
        (e.payload as { stale_reverted?: unknown } | null)?.stale_reverted
      ) {
        continue;
      }
      const m = e.dedup_key.match(/:fail:(\d+):(\d+)$/);
      if (m) initialUndone.push({ position: +m[1], setIndex: +m[2] });
    }
    const preLift: LiftState | null = liftRow
      ? preSessionLiftState(
          liftStateFrom(liftRow),
          rewindEvents.map((e) => ({
            createdAt: e.created_at,
            previous: parsePreviousLiftState(
              (e.payload as { previous?: unknown } | null)?.previous,
            ),
          })),
        )
      : null;
    return {
      lift: preLift,
      primary: {
        programExerciseId: row.id,
        liftKey: row.lift_key!,
        repMin: repRangeFor(row, session.week, phaseConfig)[0],
        sets: setsForWeek(row.sets, session.week, phaseConfig),
      },
    };
  });

  return (
    <SessionRunner
      sessionId={id}
      sessionKey={{
        phaseId: phase.id,
        slotId: session.slot_id ?? day.slot?.id ?? "",
        scheduledOn: session.scheduled_on,
        week: session.week,
        dayIndex: session.day_index,
        sessionType: session.session_type,
        title: session.title,
      }}
      label={day.label}
      exercises={day.exercises}
      initialLogs={(logs ?? []).map((l) => ({
        programExerciseId: l.program_exercise_id,
        setIndex: l.set_index,
        reps: l.reps,
        seconds: l.seconds,
        weightKg: l.weight_kg == null ? null : Number(l.weight_kg),
        rir: l.rir == null ? null : Number(l.rir),
        missedRange: l.missed_range,
      }))}
      initialUndone={initialUndone}
      history={history}
      retest={day.isRetest}
      replayCtx={{ basics, week: session.week, config: phaseConfig }}
      autoRest={athlete.ctx.profile.auto_rest_timer}
      sound={athlete.ctx.profile.rest_sound}
      vibration={athlete.ctx.profile.rest_vibration}
      keepAwake={athlete.ctx.profile.keep_screen_awake}
      showPlates={athlete.ctx.profile.show_plate_breakdown}
      targetRir={athlete.ctx.profile.target_rir}
    />
  );
}
