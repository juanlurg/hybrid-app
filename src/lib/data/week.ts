import "server-only";

import { weekContext, type LoadedAthlete } from "@/lib/data/athlete";
import { liftsBefore } from "@/lib/data/lifts-before";
import { addDays, dateForPhaseDay, type IsoDate } from "@/lib/domain/calendar";
import {
  asTrained,
  resolveDay,
  resolveWeek,
  type PhaseRow,
  type ResolvedDay,
  type SessionStatus,
} from "@/lib/domain/plan";
import { createClient } from "@/lib/supabase/server";

/**
 * How a day of the plan stands. `missed` is a strength or run day gone by
 * without a session; an optional, mobility or rest day never is.
 */
export type DayState = SessionStatus | "missed";

export interface WeekDay {
  day: ResolvedDay;
  session: { id: string; status: SessionStatus; durationSeconds: number | null } | null;
  state: DayState;
  isToday: boolean;
}

export interface ExtraSession {
  id: string;
  date: string;
  title: string;
  durationSeconds: number | null;
  /** A run of the plan logged on a day that turned out to be rest. */
  planned: boolean;
}

export interface WeekView {
  phase: PhaseRow;
  /** Inside the phase — the one week number a screen shows. */
  week: number;
  absoluteWeek: number;
  days: WeekDay[];
  /** Sessions outside the plan, whatever their day. */
  extras: ExtraSession[];
}

/** The seven days of a week with what was done on each. */
export async function loadWeek(
  athlete: LoadedAthlete,
  absoluteWeek: number,
): Promise<WeekView | null> {
  const context = weekContext(athlete, absoluteWeek);
  if (!context) return null;
  const { phase, week } = context;
  const { ctx, config, today } = athlete;
  const monday = dateForPhaseDay({ startsOn: phase.starts_on as IsoDate }, week, 0);
  const dates = Array.from({ length: 7 }, (_, i) => addDays(monday, i));

  const supabase = await createClient();
  const [{ data: sessions }, { data: mobility }] = await Promise.all([
    supabase
      .from("sessions")
      .select("id, slot_id, status, scheduled_on, title, duration_seconds")
      .eq("user_id", athlete.userId)
      .in("scheduled_on", dates),
    supabase
      .from("mobility_logs")
      .select("performed_on, completed_slugs, total_items")
      .eq("user_id", athlete.userId)
      .in("performed_on", dates),
  ]);

  const base = { ctx, config, phase, week, absoluteWeek };
  const opts = { ...base, ctx: asTrained(base, sessions ?? []) };
  const days = resolveWeek(opts);

  // A session under way keeps the weights it opened with.
  for (const s of sessions ?? []) {
    const i = days.findIndex(
      (d) => d.date === s.scheduled_on && d.slot?.id === s.slot_id,
    );
    if (s.status !== "in_progress" || i === -1) continue;
    const { data: events } = await supabase
      .from("engine_events")
      .select("lift_id, dedup_key, created_at, kind, payload")
      .eq("session_id", s.id);
    const lifts = liftsBefore(ctx.lifts, events ?? []);
    days[i] = resolveDay({ ...opts, ctx: { ...opts.ctx, lifts } }, i);
  }

  return {
    phase,
    week,
    absoluteWeek,
    days: days.map((day) => {
      const row = day.slot
        ? sessions?.find(
            (s) => s.scheduled_on === day.date && s.slot_id === day.slot?.id,
          )
        : undefined;
      const session = row
        ? { id: row.id, status: row.status, durationSeconds: row.duration_seconds }
        : null;
      let state: DayState = session?.status ?? "planned";
      if (day.group === "mobility") {
        const log = mobility?.find((m) => m.performed_on === day.date);
        const ticked = log?.completed_slugs.length ?? 0;
        if (log && ticked > 0) {
          state = ticked >= log.total_items ? "done" : "partial";
        }
      } else if (
        state === "planned" &&
        day.date < today &&
        !day.optional &&
        (day.group === "strength" || day.group === "run")
      ) {
        state = "missed";
      }
      return { day, session, state, isToday: day.date === today };
    }),
    extras: (sessions ?? [])
      .filter(
        (s) =>
          s.slot_id == null ||
          ((s.status === "done" || s.status === "partial") &&
            !days.some((d) => d.date === s.scheduled_on && d.slot?.id === s.slot_id)),
      )
      .map((s) => ({
        id: s.id,
        date: s.scheduled_on,
        title: s.title,
        durationSeconds: s.duration_seconds,
        planned: s.slot_id != null,
      })),
  };
}
