import { describe, expect, it } from "vitest";

import type { ResolvedExercise } from "@/lib/domain/plan";

import {
  closedBy,
  exerciseAfter,
  keyOf,
  nextFreeSet,
  stepAfter,
  type LogMap,
} from "./steps";

const ex = (id: string, sets: number, supersetGroup: number | null = null) =>
  ({ id, sets, supersetGroup }) as ResolvedExercise;

const entry = { value: 5, missed: false, weightKg: 100, rir: null };

/** Logs `order` one by one and returns what each tap led to. */
function walk(exercises: ResolvedExercise[], start: string) {
  const logs: LogMap = {};
  const trail: string[] = [];
  let at: ResolvedExercise | null = exercises.find((e) => e.id === start)!;
  while (at) {
    logs[keyOf(at.id, nextFreeSet(logs, at))] = entry;
    const step = stepAfter(exercises, logs, at);
    trail.push(step ? `${step.exercise.id}${step.rest ? " tras descanso" : ""}` : "fin");
    at = step?.exercise ?? null;
  }
  return trail;
}

describe("stepAfter", () => {
  it("rests between straight sets and moves on after the last", () => {
    expect(walk([ex("a", 2), ex("b", 1)], "a")).toEqual([
      "a tras descanso",
      "b tras descanso",
      "fin",
    ]);
  });

  it("alternates a superset and rests once per round, uneven sets included", () => {
    expect(walk([ex("a", 3, 1), ex("b", 2, 1), ex("c", 1)], "a")).toEqual([
      "b",
      "a tras descanso",
      "b",
      "a tras descanso",
      "c tras descanso",
      "fin",
    ]);
  });

  it("runs three back to back", () => {
    expect(walk([ex("a", 1, 1), ex("b", 1, 1), ex("c", 1, 1)], "a")).toEqual([
      "b",
      "c",
      "fin",
    ]);
  });

  it("comes back for what was jumped over", () => {
    expect(walk([ex("a", 1), ex("b", 1), ex("c", 1)], "b")).toEqual([
      "c tras descanso",
      "a tras descanso",
      "fin",
    ]);
  });
});

describe("exerciseAfter", () => {
  it("enters a half-done superset at the member behind", () => {
    const list = [ex("a", 1), ex("b", 2, 1), ex("c", 2, 1)];
    const logs = { [keyOf("b", 0)]: entry };
    expect(exerciseAfter(list, logs, list[0])?.id).toBe("c");
    expect(exerciseAfter(list, logs, null)?.id).toBe("a");
  });
});

describe("closedBy", () => {
  it("names every member of a superset whose last set the round was", () => {
    const list = [ex("a", 2, 1), ex("b", 2, 1), ex("c", 3, 1)];
    const round = (i: number) =>
      Object.fromEntries(list.map((e) => [keyOf(e.id, i), entry]));
    const at = (setIndex: number) =>
      closedBy(list, { ...round(0), ...round(1) }, { exercise: list[1], setIndex }).map(
        (e) => e.id,
      );
    expect(at(0)).toEqual([]);
    expect(at(1)).toEqual(["a", "b"]);
  });
});
