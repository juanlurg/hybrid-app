import { describe, expect, it } from "vitest";

import type { ResolvedExercise } from "./plan";
import { nextLoads, summarise } from "./summary";

const set = (reps: number, weight: number | null) => ({
  reps,
  seconds: null,
  weight_kg: weight,
  missed_range: false,
});

describe("summarise", () => {
  it("reports the load when every set went on the same one", () => {
    const s = summarise("a", "Sentadilla", true, 3, "engine", [
      set(5, 100),
      set(5, 100),
    ]);
    expect(s.weightLabel).toBe("100 kg");
    expect(s.repsLabel).toBe("5 · 5");
  });

  it("reports the spread when the athlete changed it mid-exercise", () => {
    const s = summarise("a", "Sentadilla", true, 3, "engine", [
      set(5, 100),
      set(4, 92.5),
      set(5, 92.5),
    ]);
    expect(s.weightLabel).toBe("92,5–100 kg");
  });

  it("says nothing when no set carries a load", () => {
    const s = summarise("a", "Dominadas", false, 3, "bodyweight", [
      set(8, null),
    ]);
    expect(s.weightLabel).toBe("corporal");
  });
});

describe("nextLoads", () => {
  const next = (
    weightKg: number | null,
    { isPrimary = false, isHeld = false } = {},
  ) =>
    ({ weightKg, isPrimary, breakdown: { isHeld } }) as unknown as ResolvedExercise;

  it("lists what moves, from the logged load to the resolved one", () => {
    const squat = next(105, { isPrimary: true });
    const row = next(70);
    expect(
      nextLoads([
        { next: squat, rows: [set(5, 97.5), set(5, 97.5)], struck: false },
        { next: row, rows: [set(8, 70), set(8, 70)], struck: false },
      ]),
    ).toEqual({ moves: [{ next: squat, fromKg: 97.5 }], same: 1 });
  });

  it("lists a frozen basic even though its load is the same", () => {
    const held = next(105, { isPrimary: true, isHeld: true });
    expect(nextLoads([{ next: held, rows: [set(4, 105)], struck: false }]).moves).toEqual([
      { next: held, fromKg: 105 },
    ]);
  });

  it("lists a cut RM whose next load happens to be the same", () => {
    const cut = next(105, { isPrimary: true });
    expect(
      nextLoads([{ next: cut, rows: [set(4, 105)], struck: true }]).moves,
    ).toEqual([{ next: cut, fromKg: 105 }]);
  });

  it("does not take the set worked up for a re-test as the day's load", () => {
    const squat = next(90, { isPrimary: true });
    expect(
      nextLoads([{ next: squat, rows: [set(5, 84), set(5, 110)], struck: false }]).moves[0]
        .fromKg,
    ).toBe(84);
  });

  it("keeps an undone basic, and drops what has no load to announce", () => {
    const undone = next(105, { isPrimary: true });
    expect(
      nextLoads([
        { next: undone, rows: [], struck: false },
        { next: next(null), rows: [set(8, null)], struck: false },
        { next: next(20), rows: [], struck: false },
      ]),
    ).toEqual({ moves: [{ next: undone, fromKg: null }], same: 2 });
  });
});
