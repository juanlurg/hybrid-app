import { describe, expect, it } from "vitest";

import type { RunStructure } from "@/lib/engine/run";
import { DEFAULT_ENGINE_CONFIG } from "@/lib/engine";

import type { AthleteContext } from "./plan";
import { plannedRuns, watchName, workoutText } from "./watch";

const LTHR = 182; // Z2 147–162 · Z4 171–180

describe("workoutText", () => {
  it("writes strides as an open repeat, set apart by blank lines", () => {
    const s: RunStructure = [
      { kind: "steady", workMin: 35, zone: "Z2" },
      { kind: "strides", repeat: 6, workSec: 20 },
    ];
    expect(workoutText(s, LTHR, LTHR, false)).toBe(
      [
        "- Rodaje 35m 81-89% LTHR",
        "",
        "Strides 6x",
        "- Rapido 20s",
        "- Recuperar 70s",
        "",
        "- Calma 5m 60-80% LTHR",
      ].join("\n"),
    );
  });

  it("wraps quality in the same warm-up and cool-down as the Carrera screen", () => {
    const s: RunStructure = [
      { kind: "interval", repeat: 6, workMin: 3, zone: "Z5", recMin: 2.5 },
    ];
    expect(workoutText(s, LTHR, LTHR, false)).toBe(
      [
        "- Calentar 10m 81-89% LTHR",
        "",
        "Series 6x",
        "- Serie 3m 100-110% LTHR",
        "- Recuperar 2m30s",
        "",
        "- Calma 10m 60-80% LTHR",
      ].join("\n"),
    );
  });

  it("sends the app's bpm even when intervals.icu holds another LTHR", () => {
    // Z2 at 168 is 136–150 ppm; over 182 that is 75–82 %.
    const s: RunStructure = [{ kind: "steady", workMin: 45, zone: "Z2" }];
    expect(workoutText(s, 168, 182, false)).toBe("- Rodaje 45m 75-82% LTHR");
  });

  it("gives distance in metres and race pace no pulse", () => {
    const s: RunStructure = [{ kind: "race", workKm: 21.1, zone: "RM" }];
    expect(workoutText(s, LTHR, LTHR, false)).toBe("- Carrera 21100mtr");
  });

  it("gives a Huawei a target on every step, wide where the run is by feel", () => {
    const s: RunStructure = [
      { kind: "steady", workMin: 25, zone: "Z2" },
      { kind: "strides", repeat: 4, workSec: 20 },
    ];
    expect(workoutText(s, LTHR, LTHR, true)).toBe(
      [
        "- Rodaje 25m 81-89% LTHR",
        "",
        "Strides 4x",
        "- Rapido 20s 60-110% LTHR",
        "- Recuperar 70s 60-110% LTHR",
        "",
        "- Calma 5m 60-80% LTHR",
      ].join("\n"),
    );
    const every: RunStructure = [
      { kind: "walk", workMin: 5 },
      { kind: "interval", repeat: 3, workKm: 3, zone: "RM", recMin: 3 },
      { kind: "hills", repeat: 6, workSec: 20 },
      { kind: "race", workKm: 10 },
    ];
    for (const run of [every, [{ kind: "test", workMin: 30 }] as RunStructure]) {
      const steps = workoutText(run, LTHR, LTHR, true)
        .split("\n")
        .filter((l) => l.startsWith("- "));
      expect(steps.filter((l) => !l.endsWith("% LTHR"))).toEqual([]);
    }
  });

  it("is empty when there is nothing to run", () => {
    expect(workoutText([{ kind: "rest" }], LTHR, LTHR, false)).toBe("");
  });
});

describe("watchName", () => {
  it("leaves only plain characters", () => {
    expect(watchName("Carrera", 'Flexible · 35\' Z2 + 6 strides 20"')).toBe(
      "Carrera Flexible 35 min Z2 y 6 strides 20 s",
    );
    expect(watchName("Carrera de calidad", "3×8' Z4 (rec 3')")).toBe(
      "Carrera de calidad 3x8 min Z4 rec 3 min",
    );
  });
});

describe("plannedRuns", () => {
  const slot = (id: string, session_type: string, title: string) => ({
    id,
    phase_id: "p1",
    session_type,
    title,
    position: 0,
  });
  // One phase of two weeks from Monday 21 Dec: run Tuesday, bike Thursday.
  const ctx = {
    profile: { lthr: LTHR },
    program: {},
    phases: [
      { id: "p1", key: "F1", name: "F1", position: 0, weeks: 2, starts_on: "2026-12-21" },
    ],
    slots: [slot("run", "run_easy", "Carrera"), slot("bike", "cross", "Rodillo")],
    days: [
      { phase_id: "p1", day_index: 1, slot_id: "run" },
      { phase_id: "p1", day_index: 3, slot_id: "bike" },
    ],
    exercises: [],
    prescriptions: [
      { phase_id: "p1", slot_id: "run", week: 1, prescription: "40' Z2", structure: [{ kind: "steady", workMin: 40, zone: "Z2" }] },
      { phase_id: "p1", slot_id: "run", week: 2, prescription: "50' libre", structure: null },
    ],
    lifts: [],
    exerciseSlugs: {},
  } as unknown as AthleteContext;
  const plan = (today: string, skip: string[] = []) =>
    plannedRuns({
      ctx,
      config: DEFAULT_ENGINE_CONFIG,
      today,
      skip: new Set(skip),
      watchLthr: LTHR,
      everyStep: false,
    }).map((r) => [r.external_id, r.name, r.description]);

  it("sends runs only, inside the next seven days", () => {
    expect(plan("2026-12-22")).toEqual([
      ["bloques-2026-12-22", "Carrera 40 min Z2", "- Rodaje 40m 81-89% LTHR"],
    ]);
  });

  it("gives a run without blocks its length and no target", () => {
    expect(plan("2026-12-23")).toEqual([
      ["bloques-2026-12-29", "Carrera 50 min libre", "- Carrera 50m"],
    ]);
  });

  it("skips settled dates and stops where the season does", () => {
    expect(plan("2026-12-22", ["2026-12-22"])).toEqual([]);
    expect(plan("2027-01-04")).toEqual([]);
    expect(plan("2026-12-10")).toEqual([]);
  });
});
