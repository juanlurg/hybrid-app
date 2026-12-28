/**
 * Turns database rows into what the screens render.
 *
 * Pure functions over already-fetched data: the same resolution runs on
 * the server for the first paint and in the browser after an optimistic
 * log, and both get the same numbers.
 */

import {
  formatWeight,
  isDeloadWeek,
  loadableWeight,
  plateBreakdown,
  repsForWeek,
  roundToStep,
  setsForWeek,
  workingWeight,
  type Effort,
  type EngineConfig,
  type Equipment,
  type LiftState,
  type PlateLoad,
  type ProgressionMode,
  type WeightBreakdown,
} from "@/lib/engine";
import {
  parseStructure,
  prescriptionMinutes,
  runBlocks,
  structuredBlocks,
  structureMinutes,
  type RunBlock,
} from "@/lib/engine/run";
import type { Database } from "@/lib/supabase/database.types";

import {
  DAY_LABELS,
  dateForPhaseDay,
  formatDayLong,
  type IsoDate,
  type PhaseSpan,
} from "./calendar";
import { gifFor } from "./catalog";

type Tables = Database["public"]["Tables"];

export type ProfileRow = Tables["profiles"]["Row"];
export type ProgramRow = Tables["programs"]["Row"];
export type PhaseRow = Tables["program_phases"]["Row"];
export type SlotRow = Tables["program_slots"]["Row"];
export type DayRow = Tables["program_days"]["Row"];
export type ProgramExerciseRow = Tables["program_exercises"]["Row"];
export type RunPrescriptionRow = Tables["program_run_sessions"]["Row"];
export type LiftRow = Tables["lifts"]["Row"];
export type SessionRow = Tables["sessions"]["Row"];
export type SetLogRow = Tables["set_logs"]["Row"];
export type SessionType = Database["public"]["Enums"]["session_type"];
export type SessionStatus = Database["public"]["Enums"]["session_status"];
export type LoadMode = Database["public"]["Enums"]["load_mode"];

/** Coarse grouping that drives colour and iconography. */
export type SessionGroup = "strength" | "run" | "mobility" | "rest";

export function groupOf(type: SessionType): SessionGroup {
  if (type === "strength") return "strength";
  if (type === "mobility") return "mobility";
  if (type === "rest") return "rest";
  return "run";
}

/* ── context ─────────────────────────────────────────────────── */

export interface AthleteContext {
  profile: ProfileRow;
  program: ProgramRow;
  phases: PhaseRow[];
  slots: SlotRow[];
  days: DayRow[];
  exercises: ProgramExerciseRow[];
  prescriptions: RunPrescriptionRow[];
  lifts: LiftRow[];
  /** Catalogue exercise id → slug, for what keys off the catalogue (GIFs). */
  exerciseSlugs: Record<string, string>;
}

export function phaseSpans(phases: PhaseRow[]): PhaseSpan[] {
  return phases.map((p) => ({
    id: p.id,
    key: p.key,
    name: p.name,
    position: p.position,
    weeks: p.weeks,
    // A phase always gets a start date at clone time; fall back defensively.
    startsOn: (p.starts_on ?? "1970-01-01") as IsoDate,
  }));
}

export function engineConfigFrom(
  profile: ProfileRow,
  program: ProgramRow,
): EngineConfig {
  const wave = (program.wave ?? []).map(Number).filter((n) => n > 0);
  const plates = (profile.plates_kg ?? []).map(Number).filter((n) => n > 0);
  const bells = (profile.kettlebells_kg ?? []).map(Number).filter((n) => n > 0);
  return {
    wave: wave.length ? wave : [0.75, 0.8, 0.85, 0.7],
    waveReps: [],
    cycleWeeks: program.cycle_weeks || 4,
    incLowerKg: Number(profile.inc_lower_kg ?? 5),
    incUpperKg: Number(profile.inc_upper_kg ?? 2.5),
    roundingKg: Number(profile.rounding_kg ?? 2.5),
    regressionRule: profile.regression_rule ?? "standard",
    barKg: Number(profile.bar_kg ?? 20),
    platesKg: plates.length ? plates : [25, 20, 15, 10, 5, 2.5, 1.25],
    autoDeload: profile.auto_deload ?? true,
    progressionMode: "wave",
    pctOfRm: null,
    dumbbellStepKg: Number(profile.dumbbell_step_kg ?? 2.5),
    pulleyStepKg: Number(profile.pulley_step_kg ?? 5),
    kettlebellsKg: bells.length ? bells : [12, 16],
  };
}

/**
 * The program config with this phase's progression laid over it.
 * This is also where the engine switched from absolute weeks to
 * phase-local weeks: every phase starts at wave[0], so F2 week 1 is
 * 75 % — not the deload that absolute week 8 used to land on.
 */
export function phaseEngineConfig(
  config: EngineConfig,
  phase: PhaseRow,
): EngineConfig {
  const phaseWave = (phase.wave ?? []).map(Number).filter((n) => n > 0);
  const mode = (phase.progression_mode ?? "wave") as ProgressionMode;
  // jsonb [[min, max] | null, …], parallel to the wave.
  const waveReps = Array.isArray(phase.wave_reps)
    ? phase.wave_reps.map((step) =>
        Array.isArray(step) ? ([Number(step[0]), Number(step[1])] as const) : null,
      )
    : [];
  return {
    ...config,
    wave: phaseWave.length ? phaseWave : config.wave,
    waveReps,
    cycleWeeks: phase.cycle_weeks || config.cycleWeeks,
    progressionMode: mode,
    pctOfRm: phase.pct_of_rm == null ? null : Number(phase.pct_of_rm),
  };
}

export function liftStateFrom(row: LiftRow): LiftState {
  return {
    id: row.id,
    name: row.name,
    kind: row.kind,
    e1rmKg: Number(row.e1rm_kg),
    penalty: Number(row.penalty ?? 0),
    failCount: row.fail_count ?? 0,
    hold: row.hold ?? false,
    holdAtKg: row.hold_at_kg == null ? null : Number(row.hold_at_kg),
  };
}

/* ── resolved shapes ─────────────────────────────────────────── */

export interface ResolvedExercise {
  id: string;
  position: number;
  name: string;
  tag: string;
  /** Sets after the deload adjustment. */
  sets: number;
  /** Sets as written in the plan, before the deload. */
  plannedSets: number;
  repMin: number;
  repMax: number;
  repsLabel: string;
  schemeLabel: string;
  restSeconds: number;
  restLabel: string;
  isPrimary: boolean;
  loadMode: LoadMode;
  liftKey: string | null;
  weightKg: number | null;
  weightLabel: string;
  plates: PlateLoad | null;
  breakdown: WeightBreakdown | null;
  notes: string;
  effort: Effort;
  supersetGroup: number | null;
  equipment: Equipment | null;
  /** Technique GIF, when the catalogue entry has one. */
  gif: string | null;
}

export interface ResolvedDay {
  date: IsoDate;
  dayIndex: number;
  dayLabel: string;
  dateLabel: string;
  slot: SlotRow | null;
  sessionType: SessionType;
  group: SessionGroup;
  /** Suggested, not owed: never missed, never in adherence. */
  optional: boolean;
  title: string;
  subtitle: string;
  label: string;
  exercises: ResolvedExercise[];
  primary: ResolvedExercise | null;
  prescription: string;
  runBlocks: RunBlock[];
  totalSets: number;
  estimatedMinutes: number;
  isDeload: boolean;
  /** The week this phase re-tests the RM of each day's basic. */
  isRetest: boolean;
  week: number;
  phaseId: string;
}

/* ── resolution ──────────────────────────────────────────────── */

export function restLabel(seconds: number): string {
  if (seconds >= 60 && seconds % 60 === 0) return `${seconds / 60}′`;
  if (seconds > 60) return `${Math.floor(seconds / 60)}′${seconds % 60}″`;
  return `${seconds}″`;
}

export function repsLabel(min: number, max: number): string {
  return min === max ? String(min) : `${min}-${max}`;
}

/** "127,5 kg", "+12,5 kg", "corporal", "a sensación" */
export function weightLabelFor(
  loadMode: LoadMode,
  weightKg: number | null,
): string {
  if (loadMode === "bodyweight") return "corporal";
  if (weightKg == null) return loadMode === "rpe" ? "a sensación" : "—";
  if (loadMode === "weighted_bodyweight") {
    return weightKg > 0 ? `+${formatWeight(weightKg)} kg` : "corporal";
  }
  return `${formatWeight(weightKg)} kg`;
}

/** Rough session length: ~3 min a set plus warm-up. Matches the plan's own maths. */
export function estimateMinutes(totalSets: number): number {
  return totalSets === 0 ? 0 : Math.round(totalSets * 3.1 + 12);
}

/** A row's rep range on `week`: the basic follows its wave step. */
export function repRangeFor(
  row: ProgramExerciseRow,
  week: number,
  config: EngineConfig,
): readonly [number, number] {
  return row.is_primary
    ? repsForWeek(row.rep_min, row.rep_max, week, config)
    : [row.rep_min, row.rep_max];
}

export function resolveExercise(
  row: ProgramExerciseRow,
  week: number,
  config: EngineConfig,
  liftsByKey: Map<string, LiftState>,
  exerciseSlugs: Record<string, string>,
): ResolvedExercise {
  const plannedSets = row.sets;
  const sets = setsForWeek(plannedSets, week, config);
  const [repMin, repMax] = repRangeFor(row, week, config);

  const equipment = (row.equipment ?? null) as Equipment | null;

  let weightKg: number | null = null;
  let breakdown: WeightBreakdown | null = null;

  if (row.load_mode === "engine" && row.lift_key) {
    const lift = liftsByKey.get(row.lift_key);
    if (lift) {
      breakdown = workingWeight(lift, week, config);
      weightKg = breakdown.workingKg;
    }
  } else if (row.load_mode === "fixed" || row.load_mode === "rpe") {
    // What the plan asks for, snapped to what the equipment can load.
    // By-feel work has no number until the athlete logs one; from then
    // on it is remembered like any other, just never progressed.
    weightKg =
      row.fixed_weight_kg == null
        ? null
        : loadableWeight(Number(row.fixed_weight_kg), equipment, config);
  } else if (row.load_mode === "weighted_bodyweight") {
    // Added load hangs off a belt: plate arithmetic, no bar.
    weightKg =
      row.fixed_weight_kg == null
        ? null
        : roundToStep(Number(row.fixed_weight_kg), config.roundingKg);
  }

  const usesBar =
    equipment === "barbell" || (equipment == null && row.load_mode === "engine");

  return {
    id: row.id,
    position: row.position,
    name: row.name,
    tag: row.tag ?? "",
    sets,
    plannedSets,
    repMin,
    repMax,
    repsLabel: repsLabel(repMin, repMax),
    schemeLabel: `${sets} × ${repsLabel(repMin, repMax)}${
      row.effort === "seconds" ? "″" : ""
    }`,
    restSeconds: row.rest_seconds,
    restLabel: restLabel(row.rest_seconds),
    isPrimary: row.is_primary,
    loadMode: row.load_mode,
    liftKey: row.lift_key,
    weightKg,
    weightLabel: weightLabelFor(row.load_mode, weightKg),
    plates: usesBar && weightKg != null ? plateBreakdown(weightKg, config) : null,
    breakdown,
    notes: row.notes ?? "",
    effort: (row.effort ?? "reps") as Effort,
    supersetGroup: row.superset_group ?? null,
    equipment,
    gif: gifFor(row.exercise_id ? exerciseSlugs[row.exercise_id] : undefined),
  };
}

export interface ResolveOptions {
  ctx: AthleteContext;
  config: EngineConfig;
  phase: PhaseRow;
  /** 1-based week inside the phase — what the engine runs on. */
  week: number;
  /** Absolute week in the program. Display only; the engine ignores it. */
  absoluteWeek: number;
}

export function resolveDay(
  opts: ResolveOptions,
  dayIndex: number,
): ResolvedDay {
  const { ctx, config, phase, week } = opts;
  const lthr = ctx.profile.lthr ?? 168;

  // The engine runs on the week INSIDE the phase, with the phase's own
  // progression. Absolute weeks made F2 week 1 land mid-cycle on the
  // deload step; phase-local weeks start every phase at wave[0].
  const phaseConfig = phaseEngineConfig(config, phase);

  const dayRow = ctx.days.find(
    (d) => d.phase_id === phase.id && d.day_index === dayIndex,
  );
  const prescriptionRow = ctx.prescriptions.find(
    (r) =>
      r.phase_id === phase.id && r.slot_id === dayRow?.slot_id && r.week === week,
  );
  const structure = parseStructure(prescriptionRow?.structure ?? null);
  // A run whose week is written as rest leaves a rest day.
  const slot = structure?.every((b) => b.kind === "rest")
    ? null
    : (ctx.slots.find((s) => s.id === dayRow?.slot_id) ?? null);

  const date = dateForPhaseDay({ startsOn: phase.starts_on as IsoDate }, week, dayIndex);
  const sessionType: SessionType = slot?.session_type ?? "rest";
  const group = groupOf(sessionType);

  const liftsByKey = new Map(
    ctx.lifts.map((l) => [l.key, liftStateFrom(l)] as const),
  );

  const exercises =
    slot && group === "strength"
      ? ctx.exercises
          .filter((e) => e.slot_id === slot.id)
          .sort((a, b) => a.position - b.position)
          .map((e) =>
            resolveExercise(e, week, phaseConfig, liftsByKey, ctx.exerciseSlugs),
          )
      : [];

  const prescription = slot ? (prescriptionRow?.prescription ?? "") : "";

  const totalSets = exercises.reduce((acc, e) => acc + e.sets, 0);
  const minutes =
    group === "strength"
      ? estimateMinutes(totalSets)
      : group === "run"
        ? (prescriptionRow?.target_minutes ??
          (structure ? structureMinutes(structure) : prescriptionMinutes(prescription)))
        : group === "mobility"
          ? 20
          : 0;

  return {
    date,
    dayIndex,
    dayLabel: DAY_LABELS[dayIndex],
    dateLabel: formatDayLong(date),
    slot,
    sessionType,
    group,
    optional: slot?.optional ?? false,
    title: slot?.title ?? "Descanso",
    subtitle: slot?.subtitle ?? "",
    label: slot?.label ?? "DESCANSO",
    exercises,
    primary: exercises.find((e) => e.isPrimary) ?? null,
    prescription,
    runBlocks:
      group === "run"
        ? structure
          ? structuredBlocks(structure, lthr)
          : prescription
            ? runBlocks(prescription, lthr)
            : []
        : [],
    totalSets,
    estimatedMinutes: minutes,
    isDeload: isDeloadWeek(week, phaseConfig),
    isRetest:
      phase.retest_week === week && exercises.some((e) => e.isPrimary),
    week,
    phaseId: phase.id,
  };
}

export function resolveWeek(opts: ResolveOptions): ResolvedDay[] {
  return Array.from({ length: 7 }, (_, i) => resolveDay(opts, i));
}

/** What `asTrained` needs to know of a session. */
export type TrainedOn = Pick<SessionRow, "scheduled_on" | "slot_id" | "status">;

/**
 * The week a phase asks for, with the days already lived as they were lived.
 * Moving a session to another weekday, or the whole plan to other dates,
 * rewrites the template, not the past: a date keeps the slot it was trained
 * with, and the day that holds that slot now takes the one it left, so
 * nothing of the week is owed twice nor dropped from it. A day skipped, or
 * marked and undone, holds no training and follows the template.
 */
export function asTrained(
  { phase, week, ctx }: ResolveOptions,
  sessions: TrainedOn[],
): AthleteContext {
  const phaseOf = new Map(ctx.slots.map((s) => [s.id, s.phase_id]));
  const trained = Array.from({ length: 7 }, (_, i) => {
    const date = dateForPhaseDay({ startsOn: phase.starts_on as IsoDate }, week, i);
    return sessions.flatMap((s) =>
      s.scheduled_on === date &&
      s.slot_id != null &&
      phaseOf.has(s.slot_id) &&
      s.status !== "planned" &&
      s.status !== "skipped"
        ? [s.slot_id]
        : [],
    );
  });
  // A shift can put another phase on days already lived: up to a session,
  // they were of the phase it was trained in.
  const slots = trained.map((_, i) => {
    const [next] = trained.slice(i).flat();
    const lived = next ? phaseOf.get(next) : phase.id;
    return ctx.days.find((d) => d.phase_id === lived && d.day_index === i)?.slot_id;
  });
  const kept = trained.map((ids, i) => ids.some((id) => id === slots[i]));
  trained.forEach(([id], i) => {
    if (id == null || kept[i]) return;
    const moved = slots.findIndex((s, j) => s === id && !kept[j]);
    if (moved !== -1) slots[moved] = slots[i];
    slots[i] = id;
    kept[i] = true;
  });
  return {
    ...ctx,
    days: [
      ...ctx.days.filter((d) => d.phase_id !== phase.id),
      ...slots.flatMap((slot_id, day_index) =>
        slot_id
          ? [{ id: `${phase.id}:${day_index}`, phase_id: phase.id, day_index, slot_id }]
          : [],
      ),
    ],
  };
}

/** Neighbours that share a superset come back as one group. */
export function groupSupersets<T>(
  items: T[],
  tieOf: (item: T) => number | null | undefined,
): T[][] {
  const groups: T[][] = [];
  for (const item of items) {
    const tie = tieOf(item);
    const last = groups.at(-1);
    if (last && tie != null && tieOf(last[0]) === tie) last.push(item);
    else groups.push([item]);
  }
  return groups;
}

const WEEKDAYS = [
  "lunes",
  "martes",
  "miércoles",
  "jueves",
  "viernes",
  "sábado",
  "domingo",
];

/** Words that name a kind of session, not a particular one. */
const GENERIC = new Set(["fuerza", "carrera", "sesión", "suave", "suelta"]);

/**
 * Where a day sits in its phase's "si falta un día" order — the plan's own
 * free text, "Fuerza A > Fuerza B > Z2 sábado > Fuerza C > Z2 martes".
 * A step names a day by its title ("Fuerza A"; "Larga" ⊂ "Carrera larga"),
 * by its weekday ("Z2 sábado"), or by a distinctive word of it ("Tirada
 * larga" ~ "Carrera larga"), in that order of trust. Lower is more
 * important; a day no step names ranks after all of them.
 */
export function priorityRank(
  priority: string,
  day: { title: string; dayIndex: number },
): number {
  const steps = priority
    .split(">")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const title = day.title.trim().toLowerCase();
  const titleWords = new Set(title.split(/\s+/));
  const weekday = WEEKDAYS[day.dayIndex];

  const byTitle = steps.findIndex((s) => title === s || title.includes(s));
  if (byTitle !== -1) return byTitle;
  const byWeekday = steps.findIndex((s) => s.split(/\s+/).includes(weekday));
  if (byWeekday !== -1) return byWeekday;
  const byWord = steps.findIndex((s) =>
    s
      .split(/\s+/)
      .some((w) => w.length >= 4 && !GENERIC.has(w) && titleWords.has(w)),
  );
  return byWord !== -1 ? byWord : steps.length;
}

/* ── session progress ────────────────────────────────────────── */

export interface SetSlot {
  exerciseId: string;
  setIndex: number;
  reps: number | null;
  weightKg: number | null;
  missedRange: boolean;
  logged: boolean;
}

/** Build the per-set grid the runner ticks through. */
export function buildSetGrid(
  exercises: ResolvedExercise[],
  logs: SetLogRow[],
): Map<string, SetSlot[]> {
  const byExercise = new Map<string, SetSlot[]>();
  for (const ex of exercises) {
    const rows = logs
      .filter((l) => l.program_exercise_id === ex.id)
      .sort((a, b) => a.set_index - b.set_index);
    const slots: SetSlot[] = Array.from({ length: ex.sets }, (_, i) => {
      const log = rows.find((r) => r.set_index === i);
      return {
        exerciseId: ex.id,
        setIndex: i,
        reps: log?.reps ?? null,
        weightKg: log?.weight_kg == null ? null : Number(log.weight_kg),
        missedRange: log?.missed_range ?? false,
        logged: Boolean(log),
      };
    });
    byExercise.set(ex.id, slots);
  }
  return byExercise;
}

export function completedSets(grid: Map<string, SetSlot[]>): number {
  let n = 0;
  for (const slots of grid.values()) n += slots.filter((s) => s.logged).length;
  return n;
}

export function isExerciseComplete(
  grid: Map<string, SetSlot[]>,
  exerciseId: string,
): boolean {
  const slots = grid.get(exerciseId);
  return Boolean(slots?.length) && slots!.every((s) => s.logged);
}
