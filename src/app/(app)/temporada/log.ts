import { pastSetsLabel } from "@/components/day/exercise-details";
import type { LoadedAthlete } from "@/lib/data/athlete";
import { placeDate, type IsoDate } from "@/lib/domain/calendar";
import { groupOf, phaseSpans, type SessionGroup } from "@/lib/domain/plan";
import { formatWeight } from "@/lib/engine";
import type { createClient } from "@/lib/supabase/server";

type Supabase = Awaited<ReturnType<typeof createClient>>;

export interface LogEntry {
  id: string;
  date: IsoDate;
  group: SessionGroup;
  status: "done" | "partial" | "skipped" | "in_progress";
  title: string;
  /** The basic as it was lifted, or the run's own figures. */
  detail: string;
  /** The session's record; null when there is nothing behind the row. */
  href: string | null;
}

/** The last sessions, newest first, whatever plan they belong to. */
export async function loadLog(
  supabase: Supabase,
  { userId, ctx }: LoadedAthlete,
  { limit, incomplete = false }: { limit: number; incomplete?: boolean },
): Promise<{ entries: LogEntry[]; total: number }> {
  const { data: rows, count } = await supabase
    .from("sessions")
    .select(
      "id, scheduled_on, slot_id, phase_id, session_type, status, title, duration_seconds, run_logs(duration_seconds, distance_km)",
      { count: "exact" },
    )
    .eq("user_id", userId)
    .in(
      "status",
      incomplete
        ? ["partial", "skipped", "in_progress"]
        : ["done", "partial", "skipped", "in_progress"],
    )
    .order("scheduled_on", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(limit);
  const sessions = rows ?? [];

  // The basics alone, a batch of sessions at a time: every set of a long
  // log would run into the API's row cap.
  const strengthIds = sessions
    .filter((s) => s.session_type === "strength")
    .map((s) => s.id);
  const batches = Array.from(
    { length: Math.ceil(strengthIds.length / 40) },
    (_, i) =>
      supabase
        .from("set_logs")
        .select(
          "session_id, program_exercise_id, exercise_name, weight_kg, reps, seconds",
        )
        .eq("user_id", userId)
        .in("session_id", strengthIds.slice(i * 40, (i + 1) * 40))
        .not("lift_key", "is", null)
        .order("position")
        .order("set_index"),
  );
  const sets = (await Promise.all(batches)).flatMap((r) => r.data ?? []);

  const spans = phaseSpans(ctx.phases);
  const primaries = new Set(
    ctx.exercises.filter((e) => e.is_primary).map((e) => e.id),
  );

  const entries = sessions.map((s): LogEntry => {
    const group = groupOf(s.session_type);
    const date = s.scheduled_on as IsoDate;
    let detail = "";
    let href: string | null = null;

    if (group === "strength") {
      // As it was lifted that day, never what the plan would ask today.
      const logs = sets.filter((l) => l.session_id === s.id);
      const basic =
        logs.find(
          (l) => l.program_exercise_id && primaries.has(l.program_exercise_id),
        ) ?? logs[0];
      if (basic) {
        const past = logs
          .filter((l) => l.exercise_name === basic.exercise_name)
          .map((l) => ({
            weightKg: l.weight_kg == null ? null : Number(l.weight_kg),
            value: l.reps ?? l.seconds,
            rir: null,
          }));
        detail = `${basic.exercise_name} ${pastSetsLabel({ date, sets: past }, false)}`;
      }
      if (s.status === "in_progress") href = `/sesion/${s.id}`;
      else if (s.status !== "skipped") href = `/sesion/${s.id}/resumen`;
    } else {
      const seconds = s.duration_seconds ?? s.run_logs?.duration_seconds;
      const km = s.run_logs?.distance_km;
      detail = [
        seconds ? `${Math.round(seconds / 60)}′` : null,
        km == null ? null : `${formatWeight(Number(km))} km`,
      ]
        .filter(Boolean)
        .join(" · ");
      if (s.slot_id == null) href = `/extra/${date}?id=${s.id}`;
      // A day of an earlier plan has no screen in this one.
      else if (
        s.status !== "skipped" &&
        ctx.phases.some((p) => p.id === s.phase_id) &&
        placeDate(spans, date)?.date === date
      ) {
        href = `/dia/${date}`;
      }
    }

    return {
      id: s.id,
      date,
      group,
      status: s.status as LogEntry["status"],
      title: s.title || "Sesión",
      detail,
      href,
    };
  });

  return { entries, total: count ?? entries.length };
}
