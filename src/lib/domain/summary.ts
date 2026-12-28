/**
 * Session summary maths, shared by the server resumen page and the
 * offline shell. Everything here comes off logged sets; nothing is
 * estimated.
 */

import { formatWeight } from "@/lib/engine";
import { weightLabelFor, type LoadMode, type ResolvedExercise } from "./plan";

/** The slice of a set log the summary needs — server row or local entry. */
export interface SummarySetRow {
  reps: number | null;
  seconds: number | null;
  weight_kg: number | string | null;
  missed_range: boolean;
}

export interface ExerciseSummary {
  key: string;
  name: string;
  isPrimary: boolean;
  /** Sets the plan asked for, deload included. Null when off-plan. */
  plannedSets: number | null;
  doneSets: number;
  missedSets: number;
  /** "5 · 5 · 4" — what was actually logged. */
  repsLabel: string;
  weightLabel: string;
}

export function summarise(
  key: string,
  name: string,
  isPrimary: boolean,
  plannedSets: number | null,
  loadMode: LoadMode | null,
  rows: SummarySetRow[],
): ExerciseSummary {
  const kgs = rows
    .filter((r) => r.weight_kg != null)
    .map((r) => Number(r.weight_kg));
  const loggedKg = kgs.length ? kgs[0] : null;
  // The athlete can change the load mid-exercise: say so instead of
  // reporting the first set's weight as if it held for all of them.
  // Added load keeps its sign, so "+5–7,5 kg" cannot read as bar kilos.
  const plus = loadMode === "weighted_bodyweight" ? "+" : "";
  const spread =
    kgs.length > 1 && Math.min(...kgs) !== Math.max(...kgs)
      ? `${plus}${formatWeight(Math.min(...kgs))}–${formatWeight(Math.max(...kgs))} kg`
      : null;
  return {
    key,
    name,
    isPrimary,
    plannedSets,
    doneSets: rows.length,
    missedSets: rows.filter((r) => r.missed_range).length,
    repsLabel: rows
      .map((r) => {
        const value = r.reps ?? r.seconds;
        if (value == null) return "—";
        return r.reps == null ? `${value}″` : String(value);
      })
      .join(" · "),
    weightLabel:
      spread ??
      (loadMode
        ? weightLabelFor(loadMode, loggedKg)
        : loggedKg == null
          ? "—"
          : `${formatWeight(loggedKg)} kg`),
  };
}

/** One exercise the next time it comes up, against what it went on today. */
export interface NextLoad {
  next: ResolvedExercise;
  /** Null when nothing was logged for it. */
  fromKg: number | null;
}

/**
 * Which loads are different the next time. `fromKg` is the load most sets
 * went on (the first one on a tie), so a last set worked up for a re-test
 * does not read as the weight of the day; the other end is the engine's
 * own. A basic a miss acted on (`struck`) is listed even when its load stays,
 * because staying put is its news, and so is a basic nobody did, which still
 * moves with its week.
 */
export function nextLoads(
  pairs: Array<{
    next: ResolvedExercise;
    rows: SummarySetRow[];
    struck: boolean;
  }>,
): { moves: NextLoad[]; same: number } {
  const moves: NextLoad[] = [];
  let same = 0;
  for (const { next, rows, struck } of pairs) {
    const kgs = rows.flatMap((r) =>
      r.weight_kg == null ? [] : [Number(r.weight_kg)],
    );
    const times = (kg: number) => kgs.filter((k) => k === kg).length;
    const fromKg = kgs.length
      ? kgs.reduce((best, kg) => (times(kg) > times(best) ? kg : best))
      : null;
    const news =
      next.weightKg != null &&
      (fromKg == null
        ? next.isPrimary
        : fromKg !== next.weightKg || struck || next.breakdown?.isHeld);
    if (news) moves.push({ next, fromKg });
    else same += 1;
  }
  return { moves, same };
}

/** "52′", "1 h 05′". Never a bare number of seconds. */
export function formatMinutes(seconds: number | null): string | null {
  if (!seconds || seconds <= 0) return null;
  const total = Math.round(seconds / 60);
  if (total < 60) return `${total}′`;
  return `${Math.floor(total / 60)} h ${String(total % 60).padStart(2, "0")}′`;
}
