/**
 * The plan's runs as intervals.icu workouts, which is how they reach the
 * athlete's watch, and the runs it recorded as logs of the plan. Pure:
 * `src/lib/data/watch-sync.ts` does the talking.
 */

import {
  bookends,
  hrZones,
  parseStructure,
  type RunBlockSpec,
  type RunStructure,
  type StructureZone,
} from "@/lib/engine/run";
import type { EngineConfig } from "@/lib/engine";
import type { QueueOp } from "@/lib/offline/queue";

import { addDays, daysBetween, placeDate, type IsoDate } from "./calendar";
import {
  asTrained,
  phaseSpans,
  resolveDay,
  type AthleteContext,
  type TrainedOn,
} from "./plan";

/** Days sent ahead — what intervals.icu itself forwards to Garmin — and read back. */
export const WATCH_DAYS = 7;

/** Marks the calendar events this app owns; it never touches any other. */
export const WATCH_PREFIX = "bloques-";

export interface WatchRun {
  external_id: string;
  category: "WORKOUT";
  type: "Run";
  start_date_local: string;
  name: string;
  description: string;
}

/** Seconds a hill or stride rep is worth with its recovery — as `structureMinutes`. */
const REP_SECONDS = 90;

/** A watch needs both ends of a range: Z1 has no floor and Z5 no ceiling. */
const Z1_FLOOR = 0.6;
const Z5_CEILING = 1.1;

function duration(b: RunBlockSpec): string | null {
  if (b.workKm) return `${Math.round(b.workKm * 1000)}mtr`;
  if (b.workMin) return minutes(b.workMin);
  if (b.workSec) return `${b.workSec}s`;
  return null;
}

function minutes(min: number): string {
  const secs = Math.round(min * 60);
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${m > 0 ? `${m}m` : ""}${s > 0 ? `${s}s` : ""}`;
}

/**
 * The structure as intervals.icu workout text. Pulse targets are written
 * as % of `watchLthr`, the LTHR intervals.icu holds, so the watch shows
 * the same bpm as the Carrera screen even when the two differ.
 *
 * Huawei drops a step that has no target, so with `everyStep` the ones
 * run by feel carry a range too wide to ever warn.
 */
export function workoutText(
  structure: RunStructure,
  lthr: number,
  watchLthr: number,
  everyStep: boolean,
): string {
  const pct = (bpm: number) => Math.round((bpm / watchLthr) * 100);
  const range = (lo: number, hi: number) => ` ${pct(lo)}-${pct(hi)}% LTHR`;
  const byFeel = everyStep ? range(lthr * Z1_FLOOR, lthr * Z5_CEILING) : "";
  const zones = hrZones(lthr);
  const target = (zone: StructureZone | undefined): string => {
    const z = zones.find((x) => x.key === zone);
    if (!z) return byFeel;
    return range(
      z.key === "Z1" ? lthr * Z1_FLOOR : z.loBpm,
      z.hiBpm ?? lthr * Z5_CEILING,
    );
  };
  const reps = (label: string, n: number, steps: string[]) =>
    [`\n${label} ${n}x`, ...steps, ""].join("\n");

  if (structure.some((b) => b.kind === "test")) {
    const z2 = zones.find((z) => z.key === "Z2")!;
    return [
      `- Calentar 15m${range(lthr * Z1_FLOOR, z2.hiBpm!)}`,
      `- Test 30m${byFeel}`,
      `- Calma 10m${target("Z1")}`,
    ].join("\n");
  }

  const { warmUpMin, coolDownMin } = bookends(structure);
  const lines: string[] = [];
  if (warmUpMin > 0) lines.push(`- Calentar ${warmUpMin}m${target("Z2")}`);

  for (const b of structure) {
    if (b.kind === "hills" || b.kind === "strides") {
      const [label, step] =
        b.kind === "hills" ? ["Cuestas", "Cuesta"] : ["Strides", "Rapido"];
      const work = b.workSec ?? 20;
      lines.push(
        reps(label, b.repeat ?? 1, [
          `- ${step} ${work}s${byFeel}`,
          `- Recuperar ${Math.max(30, REP_SECONDS - work)}s${byFeel}`,
        ]),
      );
      continue;
    }
    const length = duration(b);
    if (!length) continue;
    switch (b.kind) {
      case "steady":
        lines.push(`- Rodaje ${length}${target(b.zone ?? "Z2")}`);
        break;
      case "interval":
        lines.push(
          reps("Series", b.repeat ?? 1, [
            `- Serie ${length}${target(b.zone)}`,
            ...(b.recMin ? [`- Recuperar ${minutes(b.recMin)}${byFeel}`] : []),
          ]),
        );
        break;
      case "race":
        lines.push(`- Carrera ${length}${target(b.zone)}`);
        break;
      case "walk":
        lines.push(`- Caminar ${length}${byFeel}`);
        break;
    }
  }
  if (lines.length === 0) return "";
  if (coolDownMin > 0) lines.push(`- Calma ${coolDownMin}m${target("Z1")}`);
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

/**
 * Plain letters and digits only: with "·" and "'" in a workout's name a
 * Garmin stopped offering any workout at all.
 */
export function watchName(title: string, prescription: string): string {
  return `${title} ${prescription}`
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/(\d)\s*(?:''|["″])/g, "$1 s ")
    .replace(/(\d)\s*['′]/g, "$1 min ")
    .replace(/×/g, "x")
    .replace(/\+/g, " y ")
    .replace(/(\d),(\d)/g, "$1.$2")
    .replace(/[^A-Za-z0-9. -]/g, " ")
    .replace(/\s+/g, " ")
    .slice(0, 60)
    .trim();
}

/** The run the plan puts on a date, if it puts one. */
function runOn(
  ctx: AthleteContext,
  config: EngineConfig,
  sessions: TrainedOn[],
  date: IsoDate,
) {
  const placed = placeDate(phaseSpans(ctx.phases), date);
  // Outside the season `placeDate` clamps to its nearest day.
  if (!placed || placed.date !== date) return null;
  const phase = ctx.phases.find((p) => p.id === placed.phase.id)!;
  const { week, absoluteWeek } = placed;
  const opts = { ctx, config, phase, week, absoluteWeek };
  const day = resolveDay(
    { ...opts, ctx: asTrained(opts, sessions) },
    placed.dayIndex,
  );
  if (!day.slot || !day.sessionType.startsWith("run")) return null;
  return { day, slot: day.slot, phase, week };
}

/** The runs of the next `WATCH_DAYS` days, minus the dates in `skip`. */
export function plannedRuns(input: {
  ctx: AthleteContext;
  config: EngineConfig;
  /** Everything filed in the weeks looked at, strength included. */
  sessions: TrainedOn[];
  today: IsoDate;
  skip: ReadonlySet<IsoDate>;
  watchLthr: number;
  everyStep: boolean;
}): WatchRun[] {
  const { ctx, config, sessions, today, skip, watchLthr, everyStep } = input;
  const runs: WatchRun[] = [];

  for (let i = 0; i < WATCH_DAYS; i++) {
    const date = addDays(today, i);
    const run = skip.has(date) ? null : runOn(ctx, config, sessions, date);
    if (!run) continue;
    const { day, slot, phase, week } = run;

    const structure = parseStructure(
      ctx.prescriptions.find(
        (r) =>
          r.phase_id === phase.id &&
          r.slot_id === slot.id &&
          r.week === week,
      )?.structure ?? null,
    );
    const description = workoutText(
      // A reworded row has no blocks: send its length, without a zone.
      structure ?? [{ kind: "race", workMin: day.estimatedMinutes }],
      ctx.profile.lthr ?? 168,
      watchLthr,
      everyStep,
    );
    if (!description) continue;

    runs.push({
      external_id: `${WATCH_PREFIX}${date}`,
      category: "WORKOUT",
      type: "Run",
      start_date_local: `${date}T00:00:00`,
      name: watchName(day.title, day.prescription),
      description,
    });
  }
  return runs;
}

/** What a run keeps of the watch beyond its totals (`run_logs.watch`). */
export interface RunWatch {
  /** intervals.icu's id: an activity details one session only. */
  activityId: string;
  /** By intervals.icu's own zones, so each carries its ceiling. */
  zones: Array<{ upToBpm: number; seconds: number }>;
  laps: Array<{
    work: boolean;
    seconds: number;
    km: number | null;
    avgHr: number | null;
    maxHr: number | null;
  }>;
}

/** A run intervals.icu got from the watch. */
export interface WatchActivity {
  id: string;
  date: IsoDate;
  seconds: number;
  km: number | null;
  avgHr: number | null;
  rpe: number | null;
}

/** What a date's session already says. */
export interface LoggedRun {
  /** Skipped, or with figures of its own: the watch has no say. */
  closed: boolean;
  rpe: number | null;
  notes: string;
}

/**
 * The recorded runs as the same `run_log` the Carrera screen queues. A run
 * fulfils the one planned on its date — the longest, when there are several.
 */
export function recordedRuns(input: {
  ctx: AthleteContext;
  config: EngineConfig;
  sessions: TrainedOn[];
  activities: readonly WatchActivity[];
  logged: ReadonlyMap<IsoDate, LoggedRun>;
}): QueueOp[] {
  const { ctx, config, sessions, activities, logged } = input;
  const longest = new Map<IsoDate, WatchActivity>();
  for (const a of activities) {
    if (a.seconds > (longest.get(a.date)?.seconds ?? 0)) longest.set(a.date, a);
  }

  return [...longest.values()].flatMap((a): QueueOp[] => {
    const log = logged.get(a.date);
    const run = log?.closed ? null : runOn(ctx, config, sessions, a.date);
    if (!run) return [];
    const { day, slot, phase, week } = run;
    return [
      {
        kind: "run_log",
        key: {
          phaseId: phase.id,
          slotId: slot.id,
          scheduledOn: a.date,
          week,
          dayIndex: day.dayIndex,
          sessionType: day.sessionType,
          title: day.title,
        },
        prescription: day.prescription,
        durationMinutes: a.seconds / 60,
        distanceKm: a.km,
        avgHr: a.avgHr,
        decouplingPct: null,
        perceivedEffort: log?.rpe ?? a.rpe,
        notes: log?.notes ?? "",
        loggedAt: new Date().toISOString(),
      },
    ];
  });
}

/** A logged run still without the watch's detail. */
export interface BareRun {
  sessionId: string;
  scheduledOn: IsoDate;
  seconds: number | null;
  km: number | null;
}

/** Same outing: what was typed is the watch's figure, give or take rounding. */
function sameRun(run: BareRun, a: WatchActivity): boolean {
  const byKm = run.km != null && a.km != null;
  if (!byKm && run.seconds == null) return false;
  return (
    (!byKm || Math.abs(run.km! - a.km!) <= 0.15) &&
    (run.seconds == null ||
      Math.abs(run.seconds - a.seconds) <= Math.max(60, a.seconds * 0.1))
  );
}

/**
 * Which activity each logged run was. Matched on its figures, not its date:
 * a run done another day of its week is filed under the plan's
 * (`scheduled_on`). The nearest day wins, and nothing is used twice.
 */
export function pairRuns(
  runs: readonly BareRun[],
  activities: readonly WatchActivity[],
): Array<{ sessionId: string; activityId: string }> {
  const pairs = runs
    .flatMap((r) =>
      activities.filter((a) => sameRun(r, a)).map((a) => ({
        sessionId: r.sessionId,
        activityId: a.id,
        days: Math.abs(daysBetween(r.scheduledOn, a.date)),
        off: Math.abs((r.seconds ?? a.seconds) - a.seconds),
      })),
    )
    .filter((p) => p.days < 7)
    .sort((x, y) => x.days - y.days || x.off - y.off);

  const used = new Set<string>();
  return pairs.flatMap(({ sessionId, activityId }) => {
    if (used.has(sessionId) || used.has(activityId)) return [];
    used.add(sessionId).add(activityId);
    return [{ sessionId, activityId }];
  });
}
