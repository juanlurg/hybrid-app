/**
 * The order of a session: which exercise is up, and whether the clock runs
 * before it. One pair of functions decides where "Hecho" goes and what the
 * screen announces as next, so the two cannot disagree.
 */

import type { ResolvedExercise } from "@/lib/domain/plan";

/** One logged set. `value` is reps or seconds, whichever the effort counts;
    `weightKg` is the load actually moved, not necessarily the plan's. */
export interface SetEntry {
  value: number;
  missed: boolean;
  weightKg: number | null;
  rir: number | null;
}

/** By `keyOf(exerciseId, setIndex)`. */
export type LogMap = Record<string, SetEntry>;

export const keyOf = (exerciseId: string, setIndex: number) =>
  `${exerciseId}:${setIndex}`;

export function countDone(logs: LogMap, ex: ResolvedExercise): number {
  let n = 0;
  for (let i = 0; i < ex.sets; i++) if (logs[keyOf(ex.id, i)]) n++;
  return n;
}

/** The first set without an entry: deleting one leaves a gap, and the gap
    is what gets filled next. Equals `sets` once they are all done. */
export function nextFreeSet(logs: LogMap, ex: ResolvedExercise): number {
  for (let i = 0; i < ex.sets; i++) if (!logs[keyOf(ex.id, i)]) return i;
  return ex.sets;
}

/** An exercise with its superset, in plan order; alone when it has none. */
export function groupOf(
  exercises: ResolvedExercise[],
  ex: ResolvedExercise,
): ResolvedExercise[] {
  return ex.supersetGroup == null
    ? [ex]
    : exercises.filter((e) => e.supersetGroup === ex.supersetGroup);
}

/** What the set at `setIndex` finished: the exercises of its superset round
    whose last set this was. A hold with no load has nothing that would read
    its reserve. */
export function closedBy(
  exercises: ResolvedExercise[],
  logs: LogMap,
  { exercise, setIndex }: { exercise: ResolvedExercise; setIndex: number },
): ResolvedExercise[] {
  return groupOf(exercises, exercise).filter((e) => {
    const entry = logs[keyOf(e.id, setIndex)];
    return (
      e.sets - 1 === setIndex &&
      entry != null &&
      (e.effort !== "seconds" || Boolean(entry.weightKg))
    );
  });
}

/** Whose turn it is in a group: whoever is furthest behind, plan order first. */
function turnIn(
  group: ResolvedExercise[],
  logs: LogMap,
): ResolvedExercise | null {
  let turn: ResolvedExercise | null = null;
  for (const e of group) {
    if (countDone(logs, e) >= e.sets) continue;
    if (!turn || countDone(logs, e) < countDone(logs, turn)) turn = e;
  }
  return turn;
}

/** The first exercise with sets left after `from`'s group, wrapping round
    to one that was jumped over. From the top when `from` is null. */
export function exerciseAfter(
  exercises: ResolvedExercise[],
  logs: LogMap,
  from: ResolvedExercise | null,
): ResolvedExercise | null {
  const group = from ? groupOf(exercises, from) : [];
  const last = Math.max(-1, ...group.map((e) => exercises.indexOf(e)));
  const open = (e: ResolvedExercise) =>
    !group.includes(e) && countDone(logs, e) < e.sets;
  const next = exercises.slice(last + 1).find(open) ?? exercises.find(open);
  return next ? turnIn(groupOf(exercises, next), logs) : null;
}

/**
 * Where the session goes once `from` has just logged a set (already in
 * `logs`). A superset runs back to back: its round closes, and the clock
 * starts, only after the member that was last behind. Null when nothing is
 * left to do.
 */
export function stepAfter(
  exercises: ResolvedExercise[],
  logs: LogMap,
  from: ResolvedExercise,
): { exercise: ResolvedExercise; rest: boolean } | null {
  const here = turnIn(groupOf(exercises, from), logs);
  if (here) {
    return {
      exercise: here,
      rest: countDone(logs, here) >= countDone(logs, from),
    };
  }
  const next = exerciseAfter(exercises, logs, from);
  return next ? { exercise: next, rest: true } : null;
}

/** "5", "8-10", "20-30″" — what one set asks for. */
export function targetLabel(ex: ResolvedExercise): string {
  return ex.repsLabel + (ex.effort === "seconds" ? "″" : "");
}
