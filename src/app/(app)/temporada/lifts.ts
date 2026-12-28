import { addDays, formatDayShort, type IsoDate } from "@/lib/domain/calendar";
import type { LiftRow } from "@/lib/domain/plan";
import type { createClient } from "@/lib/supabase/server";

type Supabase = Awaited<ReturnType<typeof createClient>>;

export interface LiftProgress {
  lift: LiftRow;
  /** The heaviest set ever logged, from this plan or an earlier one. */
  best: {
    weightKg: number;
    reps: number;
    sessionId: string;
    on: string;
  } | null;
  /**
   * Heaviest set of the last cycle, week by week since the season started.
   * A window of one cycle always holds its heavy week, so the line moves
   * when the lift does and not with the wave.
   */
  trend: Array<number | null>;
}

/**
 * How each basic is going.
 *
 * One query per lift: a single ordered query over every set would need a
 * cap, and the cap would silently drop the lighter lifts — a press record
 * buried under hundreds of heavier squat sets would read as "no hay récord"
 * when there is one.
 */
export async function loadLiftProgress(
  supabase: Supabase,
  userId: string,
  lifts: LiftRow[],
  seasonStart: IsoDate,
  weeksLived: number,
  cycleWeeks: number,
): Promise<LiftProgress[]> {
  return Promise.all(
    lifts.map(async (lift) => {
      const sets = () =>
        supabase
          .from("set_logs")
          .select(
            "weight_kg, reps, session_id, logged_at, sessions(scheduled_on)",
          )
          .eq("user_id", userId)
          .eq("lift_key", lift.key)
          .not("weight_kg", "is", null)
          .not("reps", "is", null);
      const [{ data: best }, { data: season }] = await Promise.all([
        sets()
          .order("weight_kg", { ascending: false })
          .order("reps", { ascending: false })
          .limit(1)
          .maybeSingle(),
        sets().gte("logged_at", seasonStart).order("logged_at"),
      ]);
      const trend = Array.from({ length: weeksLived }, (_, i) => {
        const to = addDays(seasonStart, (i + 1) * 7);
        const from = addDays(to, -cycleWeeks * 7);
        const kg = (season ?? [])
          .filter((s) => s.logged_at >= from && s.logged_at < to)
          .map((s) => Number(s.weight_kg));
        return kg.length ? Math.max(...kg) : null;
      });
      return {
        lift,
        best: best && {
          weightKg: Number(best.weight_kg),
          reps: best.reps!,
          sessionId: best.session_id,
          on: formatDayShort(
            best.sessions?.scheduled_on ?? best.logged_at.slice(0, 10),
          ),
        },
        trend,
      };
    }),
  );
}
