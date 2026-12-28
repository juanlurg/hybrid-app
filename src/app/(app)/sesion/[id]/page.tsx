import { redirect } from "next/navigation";

import { CloseSession } from "@/components/session/close-session";
import { LocalSessionRunner } from "@/components/session/local-session-runner";
import { requireAthlete } from "@/lib/data/athlete";
import { loadExerciseHistory } from "@/lib/data/history";
import { liftMovedOn, liftsBefore } from "@/lib/data/lifts-before";
import {
  liftStateFrom,
  phaseEngineConfig,
  repRangeFor,
  resolveDay,
} from "@/lib/domain/plan";
import { setsForWeek } from "@/lib/engine";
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
  const closed = session.status === "done" || session.status === "partial";
  if (closed && corregir == null) redirect(`/sesion/${id}/resumen`);

  const sessionKey = {
    phaseId: session.phase_id ?? "",
    slotId: session.slot_id ?? "",
    scheduledOn: session.scheduled_on,
    week: session.week,
    dayIndex: session.day_index,
    sessionType: session.session_type,
    title: session.title,
  };
  /** Nothing left to train it from: it can be read or closed, not resumed. */
  const stranded = () => {
    if (closed) redirect(`/sesion/${id}/resumen`);
    return (
      <CloseSession
        sessionId={id}
        sessionKey={session.phase_id && session.slot_id ? sessionKey : null}
        title={session.title}
        sets={logs?.length ?? 0}
        lastSetAt={(logs ?? []).map((l) => l.logged_at).sort().at(-1) ?? null}
      />
    );
  };

  const phase = athlete.ctx.phases.find((p) => p.id === session.phase_id);
  if (!phase) return stranded();

  const placement = placeDate(phaseSpans(athlete.ctx.phases), session.scheduled_on);
  const absoluteWeek = placement?.absoluteWeek ?? session.week;

  const { data: events } = await supabase
    .from("engine_events")
    .select("lift_id, dedup_key, created_at, reverted_at, kind, payload")
    .eq("session_id", id);
  const ctx = {
    ...athlete.ctx,
    // The session's own exercises, wherever its weekday points by now.
    days: athlete.ctx.days.map((d) =>
      session.slot_id && d.phase_id === phase.id && d.day_index === session.day_index
        ? { ...d, slot_id: session.slot_id }
        : d,
    ),
    lifts: liftsBefore(athlete.ctx.lifts, events ?? []),
  };
  const liftOf = new Map(ctx.lifts.map((row) => [row.key, liftStateFrom(row)]));

  const day = resolveDay(
    {
      ctx,
      config: athlete.config,
      phase,
      week: session.week,
      absoluteWeek,
    },
    session.day_index,
  );

  if (day.exercises.length === 0) return stranded();

  // The plan may have moved on since these sets were logged. They keep their
  // place, which is their key, and the exercise they were lifted with.
  const taken = new Set((logs ?? []).map((l) => l.position));
  let free = Math.max(...taken, ...day.exercises.map((e) => e.position));
  const swapped = new Set<string>();
  const exercises = day.exercises.map((e) => {
    const logged = logs?.find((l) => l.program_exercise_id === e.id);
    if (!logged) return taken.has(e.position) ? { ...e, position: ++free } : e;
    if (logged.exercise_name === e.name) return { ...e, position: logged.position };
    swapped.add(e.id);
    return {
      ...e,
      position: logged.position,
      name: logged.exercise_name,
      loadMode: logged.weight_kg == null ? ("bodyweight" as const) : ("fixed" as const),
      weightKg: logged.weight_kg == null ? null : Number(logged.weight_kg),
      equipment: null,
      plates: null,
      notes: "",
      gif: null,
    };
  });

  const history = await loadExerciseHistory(
    supabase,
    athlete.userId,
    athlete.ctx.exercises,
    exercises.flatMap((e) => (swapped.has(e.id) ? [] : [e.id])),
    { id, date: session.started_at?.slice(0, 10) ?? session.scheduled_on },
  );

  /* ── what the client engine needs to run the fold locally ──── */
  const phaseConfig = phaseEngineConfig(athlete.config, phase);
  const primaryRows = athlete.ctx.exercises
    .filter((e) => e.slot_id === day.slot?.id && e.is_primary && e.lift_key)
    .sort((a, b) => a.position - b.position);

  const initialUndone: Array<{ position: number; setIndex: number }> = [];
  for (const e of events ?? []) {
    if (!e.kind.startsWith("fail_") || !e.reverted_at || !e.dedup_key) continue;
    // System stale-reverts are not athlete undos — same rule as sync.
    if ((e.payload as { stale_reverted?: unknown } | null)?.stale_reverted) {
      continue;
    }
    const m = e.dedup_key.match(/:fail:(\d+):(\d+)$/);
    if (m) initialUndone.push({ position: +m[1], setIndex: +m[2] });
  }
  const movedOn = await Promise.all(
    primaryRows.map((row) => {
      const lift = ctx.lifts.find((l) => l.key === row.lift_key);
      return lift ? liftMovedOn(supabase, lift.id, session) : false;
    }),
  );
  const basics = primaryRows.map((row, i) => ({
    // Null folds nothing: a miss corrected now changes no weight.
    lift: movedOn[i] ? null : (liftOf.get(row.lift_key!) ?? null),
    primary: {
      programExerciseId: row.id,
      liftKey: row.lift_key!,
      repMin: repRangeFor(row, session.week, phaseConfig)[0],
      sets: setsForWeek(row.sets, session.week, phaseConfig),
    },
  }));

  return (
    <SessionRunner
      sessionId={id}
      sessionKey={{ ...sessionKey, slotId: day.slot?.id ?? "" }}
      correcting={closed}
      savedNote={session.notes ?? ""}
      label={day.title}
      exercises={exercises}
      initialLogs={(logs ?? []).map((l) => ({
        programExerciseId: l.program_exercise_id,
        setIndex: l.set_index,
        reps: l.reps,
        seconds: l.seconds,
        weightKg: l.weight_kg == null ? null : Number(l.weight_kg),
        rir: l.rir == null ? null : Number(l.rir),
        missedRange: l.missed_range,
        loggedAt: l.logged_at,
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
