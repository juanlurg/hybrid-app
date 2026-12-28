import { describe, expect, it } from "vitest";

import type { RunStructure } from "@/lib/engine/run";
import { DEFAULT_ENGINE_CONFIG } from "@/lib/engine";

import type { AthleteContext, TrainedOn } from "./plan";
import {
  pairRuns,
  plannedRuns,
  recordedRuns,
  watchName,
  workoutText,
  type LoggedRun,
  type WatchActivity,
} from "./watch";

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

describe("plannedRuns", () => {
  const plan = (today: string, skip: string[] = []) =>
    plannedRuns({
      ctx,
      config: DEFAULT_ENGINE_CONFIG,
      sessions: [],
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

describe("recordedRuns", () => {
  const run = (date: string, over: Partial<WatchActivity> = {}): WatchActivity => ({
    id: date,
    date,
    seconds: 2563,
    km: 5.01,
    avgHr: 154,
    rpe: null,
    ...over,
  });
  const read = (
    activities: WatchActivity[],
    logged: Array<[string, LoggedRun]> = [],
    sessions: TrainedOn[] = [],
  ) =>
    recordedRuns({
      ctx,
      config: DEFAULT_ENGINE_CONFIG,
      sessions,
      activities,
      logged: new Map(logged),
    });

  it("reads a week whose days were swapped as it was lived", () => {
    // The template has the run on Tuesday; the bike was ridden that day.
    const bike = [{ scheduled_on: "2026-12-22", slot_id: "bike", status: "done" as const }];
    expect(read([run("2026-12-22")], [], bike)).toEqual([]);
    expect(read([run("2026-12-24")], [], bike)).toMatchObject([
      { key: { slotId: "run", scheduledOn: "2026-12-24", dayIndex: 3 } },
    ]);
  });

  it("logs a run against the one planned on its date", () => {
    expect(read([run("2026-12-22")])).toEqual([
      {
        kind: "run_log",
        key: {
          phaseId: "p1",
          slotId: "run",
          scheduledOn: "2026-12-22",
          week: 1,
          dayIndex: 1,
          sessionType: "run_easy",
          title: "Carrera",
        },
        prescription: "40' Z2",
        durationMinutes: 2563 / 60,
        distanceKm: 5.01,
        avgHr: 154,
        decouplingPct: null,
        perceivedEffort: null,
        notes: "",
        loggedAt: expect.any(String),
      },
    ]);
  });

  it("takes the longest of the day and ignores days without a planned run", () => {
    const ops = read([
      run("2026-12-22", { seconds: 300 }),
      run("2026-12-22", { seconds: 2400 }),
      run("2026-12-23"),
      run("2026-12-24"),
      run("2026-12-15"),
    ]);
    expect(ops).toHaveLength(1);
    expect(ops[0]).toMatchObject({ durationMinutes: 40 });
  });

  it("leaves a closed day alone and keeps the RPE of one only ticked", () => {
    const day = run("2026-12-22", { rpe: 3 });
    expect(
      read([day], [["2026-12-22", { closed: true, rpe: null, notes: "" }]]),
    ).toEqual([]);
    expect(
      read([day], [["2026-12-22", { closed: false, rpe: 6, notes: "bien" }]]),
    ).toMatchObject([{ perceivedEffort: 6, notes: "bien", avgHr: 154 }]);
  });
});

describe("pairRuns", () => {
  const act = (id: string, date: string, seconds: number, km: number | null) => ({
    id, date, seconds, km, avgHr: 150, rpe: null,
  });
  const bare = (sessionId: string, scheduledOn: string, min: number | null, km: number | null) => ({
    sessionId, scheduledOn, seconds: min == null ? null : min * 60, km,
  });

  it("finds a run done two days before the plan's date", () => {
    expect(
      pairRuns(
        [bare("tue", "2026-12-22", 43, 5.01), bare("sat", "2026-12-26", 50, 6.14)],
        [act("a", "2026-12-22", 2563, 5.01), act("b", "2026-12-24", 2990, 6.14)],
      ),
    ).toEqual([
      { sessionId: "tue", activityId: "a" },
      { sessionId: "sat", activityId: "b" },
    ]);
  });

  it("gives an activity to one session only, the nearest", () => {
    expect(
      pairRuns(
        [bare("far", "2026-12-26", 43, 5), bare("near", "2026-12-22", 43, 5)],
        [act("a", "2026-12-22", 2563, 5.01)],
      ),
    ).toEqual([{ sessionId: "near", activityId: "a" }]);
  });

  it("leaves out other figures, other weeks and a run without any", () => {
    const a = [act("a", "2026-12-22", 2563, 5.01)];
    expect(pairRuns([bare("s", "2026-12-22", 43, 6)], a)).toEqual([]);
    expect(pairRuns([bare("s", "2026-12-22", 30, 5)], a)).toEqual([]);
    expect(pairRuns([bare("s", "2026-12-29", 43, 5.01)], a)).toEqual([]);
    expect(pairRuns([bare("s", "2026-12-22", null, null)], a)).toEqual([]);
  });

  it("goes by the minutes when there is no distance", () => {
    expect(
      pairRuns([bare("s", "2026-12-22", 43, null)], [act("a", "2026-12-22", 2563, 5.01)]),
    ).toHaveLength(1);
  });
});
