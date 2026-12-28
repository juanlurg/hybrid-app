import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { liftStateFrom, type LiftRow } from "@/lib/domain/plan";
import { parsePreviousLiftState, preSessionLiftState } from "@/lib/engine/replay";
import type { Database, Tables } from "@/lib/supabase/database.types";

/** The events of a session, as far as rewinding its lifts needs them. */
export type SessionEvent = Pick<
  Tables<"engine_events">,
  "lift_id" | "dedup_key" | "created_at" | "kind" | "payload"
>;

/**
 * Each lift as it was BEFORE a session, from the state its events carry.
 * Both the weights on screen and the fold start from it: a miss changes the
 * next session, never the one it happened in. Clean releases rewind too,
 * the same rule as the sync route.
 */
export function liftsBefore(lifts: LiftRow[], events: SessionEvent[]): LiftRow[] {
  return lifts.map((row) => {
    const lift = preSessionLiftState(
      liftStateFrom(row),
      events
        .filter(
          (e) =>
            e.lift_id === row.id &&
            (e.kind === "fail_hold" ||
              e.kind === "fail_penalty" ||
              e.kind === "clean_reset") &&
            e.dedup_key,
        )
        .map((e) => ({
          createdAt: e.created_at,
          previous: parsePreviousLiftState(
            (e.payload as { previous?: unknown } | null)?.previous,
          ),
        })),
    );
    return {
      ...row,
      e1rm_kg: lift.e1rmKg,
      penalty: lift.penalty,
      fail_count: lift.failCount,
      hold: lift.hold,
      hold_at_kg: lift.holdAtKg,
    };
  });
}

/**
 * True once something after this session changed the lift's freeze or its
 * misses. From then on a correction rewrites its sets and nothing else: the
 * lift answers to what came last, not to what was corrected last.
 */
export async function liftMovedOn(
  supabase: SupabaseClient<Database>,
  liftId: string,
  session: Pick<Tables<"sessions">, "id" | "completed_at">,
): Promise<boolean> {
  if (!session.completed_at) return false;
  const { count } = await supabase
    .from("engine_events")
    .select("id", { count: "exact", head: true })
    .eq("lift_id", liftId)
    .in("kind", ["fail_hold", "fail_penalty", "clean_reset", "rm_retest"])
    .is("reverted_at", null)
    .or(`session_id.is.null,session_id.neq.${session.id}`)
    .gt("created_at", session.completed_at);
  return (count ?? 0) > 0;
}
