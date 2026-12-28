import { describe, expect, it } from "vitest";

import { DEFAULT_ENGINE_CONFIG } from "@/lib/engine";

import {
  asTrained,
  priorityRank,
  resolveExercise,
  type ProgramExerciseRow,
  type ResolveOptions,
  type TrainedOn,
} from "./plan";

describe("priorityRank", () => {
  const f2 = "Fuerza A > Fuerza B > Z2 sábado > Fuerza C > Z2 martes";

  it("matches a step by the day's title", () => {
    expect(priorityRank(f2, { title: "Fuerza A", dayIndex: 0 })).toBe(0);
    expect(priorityRank(f2, { title: "Fuerza C", dayIndex: 4 })).toBe(3);
  });

  it("matches a step by the weekday it names", () => {
    expect(priorityRank(f2, { title: "Carrera larga", dayIndex: 5 })).toBe(2);
    expect(priorityRank(f2, { title: "Carrera", dayIndex: 1 })).toBe(4);
  });

  it("matches a distinctive word, never a generic one", () => {
    const f4 = "Tirada larga > Calidad > Fuerza A > Z2 miércoles > Fuerza B";
    expect(priorityRank(f4, { title: "Carrera larga", dayIndex: 5 })).toBe(0);
    expect(priorityRank(f4, { title: "Carrera calidad", dayIndex: 1 })).toBe(1);
    // "Carrera" alone must not claim "Tirada larga" or "Calidad".
    expect(priorityRank(f4, { title: "Carrera", dayIndex: 6 })).toBe(5);
  });

  it("ranks an unnamed day after every step", () => {
    expect(priorityRank(f2, { title: "Movilidad", dayIndex: 3 })).toBe(5);
    expect(priorityRank("", { title: "Fuerza A", dayIndex: 0 })).toBe(0);
  });
});

describe("asTrained", () => {
  const slots = [
    ...["a", "run", "b", "mob", "c", "rest"].map((id) => ({ id, phase_id: "f2" })),
    ...["a0", "run0", "mob0", "b0"].map((id) => ({ id, phase_id: "f1" })),
  ];
  const f1 = ["a0", "run0", "mob0", "b0"];
  /** The week of Monday 2 November as `template` has it now. */
  const week = (
    template: string[],
    lived: Record<string, string | null>,
    { phase = "f2", status = "done" }: { phase?: string; status?: TrainedOn["status"] } = {},
  ) => {
    const days = (phase_id: string, ids: string[]) =>
      ids.map((slot_id, day_index) => ({ phase_id, day_index, slot_id }));
    const opts = {
      phase: { id: phase, starts_on: "2026-10-26" },
      week: 2,
      ctx: { slots, days: [...days("f1", f1), ...days("f2", template)] },
    } as unknown as ResolveOptions;
    return asTrained(
      opts,
      Object.entries(lived).map(([scheduled_on, slot_id]) => ({
        scheduled_on,
        slot_id,
        status,
      })),
    )
      .days.filter((d) => d.phase_id === phase)
      .map((d) => d.slot_id);
  };

  it("undoes a swap of two sessions on the days that lived them", () => {
    expect(
      week(["run", "a", "b"], { "2026-11-02": "a", "2026-11-03": "run" }),
    ).toEqual(["a", "run", "b"]);
    // Only one of them trained: the other is still owed, once.
    expect(week(["run", "a", "b"], { "2026-11-02": "a" })).toEqual(["a", "run", "b"]);
  });

  it("gives the rest day back when a session was swapped with it", () => {
    expect(
      week(["a", "run", "b", "c", "mob"], { "2026-11-02": "a", "2026-11-06": "c" }),
    ).toEqual(["a", "run", "b", "mob", "c"]);
  });

  it("keeps the phase a day was trained in when the plan moved", () => {
    const lived = { "2026-11-02": "a", "2026-11-03": "run", "2026-11-06": "c" };
    const template = ["a", "run", "b", "mob", "c"];
    expect(week(template, lived, { phase: "f1" })).toEqual(template);
    // The days after the last one lived belong to the phase there now.
    expect(week(template, { "2026-11-02": "a" }, { phase: "f1" })).toEqual([
      "a",
      "run0",
      "mob0",
      "b0",
    ]);
  });

  it("lets a skipped or undone day follow the template", () => {
    for (const status of ["planned", "skipped"] as const) {
      expect(week(["run", "a"], { "2026-11-02": "a" }, { status })).toEqual(["run", "a"]);
    }
  });

  it("leaves the template alone otherwise", () => {
    expect(week(["run", "a"], { "2026-11-02": "run" })).toEqual(["run", "a"]);
    expect(week(["run", "a"], { "2026-11-09": "a" })).toEqual(["run", "a"]);
    expect(week(["run", "a"], { "2026-11-02": null })).toEqual(["run", "a"]);
    expect(week(["run", "a"], { "2026-11-02": "of another plan" })).toEqual(["run", "a"]);
  });
});

describe("resolveExercise · technique GIF", () => {
  const row = {
    id: "pe-1",
    exercise_id: "cat-1",
    position: 0,
    name: "Fondos",
    sets: 3,
    rep_min: 8,
    rep_max: 10,
    rest_seconds: 120,
    is_primary: false,
    load_mode: "bodyweight",
    effort: "reps",
  } as ProgramExerciseRow;
  const resolve = (r: ProgramExerciseRow, slugs: Record<string, string>) =>
    resolveExercise(r, 1, DEFAULT_ENGINE_CONFIG, new Map(), slugs);

  it("follows the catalogue slug to its GIF", () => {
    expect(resolve(row, { "cat-1": "fondos" }).gif).toBe(
      "/ejercicios/0251-9WTm7dq.gif",
    );
  });

  it("has none off the catalogue or for a slug without one", () => {
    expect(resolve({ ...row, exercise_id: null }, {}).gif).toBeNull();
    expect(resolve(row, { "cat-1": "mi-ejercicio" }).gif).toBeNull();
  });
});
