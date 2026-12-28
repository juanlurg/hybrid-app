import "server-only";

import { liftStateFrom, type LiftRow } from "@/lib/domain/plan";
import { parsePreviousLiftState, preSessionLiftState } from "@/lib/engine/replay";
import type { Tables } from "@/lib/supabase/database.types";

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
