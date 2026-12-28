"use server";

import { revalidatePath } from "next/cache";

import { loadAthlete } from "@/lib/data/athlete";
import { queueWatchSync } from "@/lib/data/watch-sync";
import { createClient } from "@/lib/supabase/server";
import { formatWeight, loadableWeight, roundToStep } from "@/lib/engine";
import { seedWeightKg, TIMED_SLUGS } from "@/lib/domain/catalog";
import type { ProgramExerciseRow } from "@/lib/domain/plan";
import type { Database } from "@/lib/supabase/database.types";

type Result = { ok: boolean; error?: string };

const NO_SESSION: Result = { ok: false, error: "Sin sesión iniciada." };
const BASIC_STAYS: Result = {
  ok: false,
  error: "El básico no se cambia ni se quita: de él salen los pesos del día.",
};

/** The athlete reads what happened; the log, why. */
function saveFailed(error: { message: string }): Result {
  console.error("[program] save failed", { message: error.message });
  return { ok: false, error: "No se ha podido guardar. Inténtalo otra vez." };
}

async function guard() {
  const athlete = await loadAthlete();
  if (!athlete) return null;
  return athlete;
}

/** Slot ids the athlete owns — the authorisation check for every edit. */
function ownsSlot(
  athlete: NonNullable<Awaited<ReturnType<typeof loadAthlete>>>,
  slotId: string,
) {
  return athlete.ctx.slots.some((s) => s.id === slotId);
}

/**
 * Sets, reps, rest and pinned load of one row, saved together. The basic's
 * load comes from its RM, never from here; an accessory's lands on what its
 * equipment can rack.
 */
export async function updateExercise(
  exerciseId: string,
  patch: {
    sets: number;
    repMin: number;
    repMax: number;
    restSeconds: number;
    fixedWeightKg: number | null;
  },
): Promise<Result> {
  const athlete = await guard();
  if (!athlete) return NO_SESSION;
  const row = athlete.ctx.exercises.find((e) => e.id === exerciseId);
  if (!row) return { ok: false, error: "Ese ejercicio ya no está en el plan." };
  if (patch.repMax < patch.repMin) {
    return { ok: false, error: "El rango de reps está invertido." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("program_exercises")
    .update({
      sets: Math.max(1, Math.min(12, patch.sets)),
      rep_min: Math.max(1, patch.repMin),
      rep_max: patch.repMax,
      rest_seconds: Math.max(0, patch.restSeconds),
      ...(row.load_mode !== "engine" && patch.fixedWeightKg != null
        ? {
            fixed_weight_kg: Math.max(
              0,
              loadableWeight(patch.fixedWeightKg, row.equipment, athlete.config),
            ),
          }
        : {}),
    })
    .eq("id", exerciseId);
  if (error) return saveFailed(error);
  revalidatePath("/", "layout");
  return { ok: true };
}

/**
 * One place up or down. Exercises tied in a superset travel as one: they are
 * a superset only while they are neighbours.
 */
export async function moveExercise(
  exerciseId: string,
  direction: -1 | 1,
): Promise<Result> {
  const athlete = await guard();
  if (!athlete) return NO_SESSION;
  const row = athlete.ctx.exercises.find((e) => e.id === exerciseId);
  if (!row) return { ok: false, error: "Ese ejercicio ya no está en el plan." };

  const siblings = athlete.ctx.exercises
    .filter((e) => e.slot_id === row.slot_id)
    .sort((a, b) => a.position - b.position);
  const groups: ProgramExerciseRow[][] = [];
  for (const e of siblings) {
    const last = groups.at(-1);
    if (e.superset_group != null && last?.[0].superset_group === e.superset_group) {
      last.push(e);
    } else groups.push([e]);
  }
  const g = groups.findIndex((group) => group.includes(row));
  const inside = groups[g].indexOf(row) + direction;
  if (inside >= 0 && inside < groups[g].length) {
    const from = inside - direction;
    [groups[g][from], groups[g][inside]] = [groups[g][inside], groups[g][from]];
  } else {
    const target = g + direction;
    if (target < 0 || target >= groups.length) return { ok: true };
    [groups[g], groups[target]] = [groups[target], groups[g]];
  }
  const moved = groups
    .flat()
    .map((e, i) => ({ ...e, position: siblings[i].position }))
    .filter((e, i) => e.id !== siblings[i].id);

  const supabase = await createClient();
  const { error } = await supabase
    .from("program_exercises")
    .upsert(moved, { onConflict: "id" });
  if (error) return saveFailed(error);
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function deleteExercise(exerciseId: string): Promise<Result> {
  const athlete = await guard();
  if (!athlete) return NO_SESSION;
  const row = athlete.ctx.exercises.find((e) => e.id === exerciseId);
  if (!row) return { ok: false, error: "Ese ejercicio ya no está en el plan." };
  if (row.is_primary) return BASIC_STAYS;

  const supabase = await createClient();
  const { error } = await supabase
    .from("program_exercises")
    .delete()
    .eq("id", exerciseId);
  if (error) return saveFailed(error);
  revalidatePath("/", "layout");
  return { ok: true };
}

/**
 * Put a row back exactly as it was — the undo of a change, a swap or a
 * delete. Deleting it cut its logged sets loose (`on delete set null`), and
 * the same id does not bring them back, so they are tied again by name.
 */
export async function restoreExercise(row: ProgramExerciseRow): Promise<Result> {
  const athlete = await guard();
  if (!athlete) return NO_SESSION;
  if (!ownsSlot(athlete, row.slot_id)) {
    return { ok: false, error: "Sesión no encontrada." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("program_exercises")
    .upsert(row, { onConflict: "id" });
  if (error) return saveFailed(error);

  if (!athlete.ctx.exercises.some((e) => e.id === row.id)) {
    const { data: sessions } = await supabase
      .from("sessions")
      .select("id")
      .eq("user_id", athlete.userId)
      .eq("slot_id", row.slot_id);
    await supabase
      .from("set_logs")
      .update({ program_exercise_id: row.id })
      .eq("user_id", athlete.userId)
      .is("program_exercise_id", null)
      .eq("exercise_name", row.name)
      .in("session_id", (sessions ?? []).map((s) => s.id));
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

/**
 * What a catalogue entry brings to an accessory row: its own load mode and
 * equipment, and a rackable starting weight instead of a "—". Only a basic
 * takes its load from an RM, so a barbell lift lands here pinned.
 */
async function fromCatalog(
  catalogId: string,
  athlete: NonNullable<Awaited<ReturnType<typeof loadAthlete>>>,
) {
  const supabase = await createClient();
  const { data: cat } = await supabase
    .from("exercises")
    .select("id, slug, name, modality, equipment, default_rest_seconds")
    .eq("id", catalogId)
    .maybeSingle();
  if (!cat) return null;
  const loadMode = cat.modality === "engine" ? "fixed" : cat.modality;
  return {
    restSeconds: cat.default_rest_seconds,
    row: {
      exercise_id: cat.id,
      name: cat.name,
      equipment: cat.equipment,
      load_mode: loadMode,
      lift_key: null,
      fixed_weight_kg:
        loadMode === "fixed"
          ? seedWeightKg(cat.equipment, athlete.config)
          : loadMode === "weighted_bodyweight"
            ? 0
            : null,
      effort: TIMED_SLUGS.has(cat.slug) ? "seconds" : "reps",
    },
  };
}

/** Reps where nothing says otherwise; on timed work the same pair is seconds. */
const defaultRange = (effort: string) =>
  effort === "seconds" ? { rep_min: 20, rep_max: 30 } : { rep_min: 8, rep_max: 10 };

/**
 * Another exercise in the same place: position, sets, reps, rest and superset
 * stay, load and equipment are the new one's, and the old one's cue goes.
 */
export async function swapExercise(
  exerciseId: string,
  catalogId: string,
): Promise<Result> {
  const athlete = await guard();
  if (!athlete) return NO_SESSION;
  const row = athlete.ctx.exercises.find((e) => e.id === exerciseId);
  if (!row) return { ok: false, error: "Ese ejercicio ya no está en el plan." };
  if (row.is_primary) return BASIC_STAYS;
  const next = await fromCatalog(catalogId, athlete);
  if (!next) return { ok: false, error: "Ejercicio no encontrado en el catálogo." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("program_exercises")
    .update({
      ...next.row,
      tag: "",
      notes: "",
      ...((next.row.effort === "seconds") !== (row.effort === "seconds")
        ? defaultRange(next.row.effort)
        : {}),
    })
    .eq("id", exerciseId);
  if (error) return saveFailed(error);
  revalidatePath("/", "layout");
  return { ok: true };
}

/** A catalogue exercise at the end of a session. `id` is what undo deletes. */
export async function addExercise(
  slotId: string,
  catalogId: string,
): Promise<Result & { id?: string }> {
  const athlete = await guard();
  if (!athlete) return NO_SESSION;
  if (!ownsSlot(athlete, slotId)) return { ok: false, error: "Sesión no encontrada." };
  const next = await fromCatalog(catalogId, athlete);
  if (!next) return { ok: false, error: "Ejercicio no encontrado en el catálogo." };

  const siblings = athlete.ctx.exercises.filter((e) => e.slot_id === slotId);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("program_exercises")
    .insert({
      ...next.row,
      ...defaultRange(next.row.effort),
      slot_id: slotId,
      position: siblings.reduce((max, e) => Math.max(max, e.position), 0) + 1,
      sets: 3,
      rest_seconds: next.restSeconds,
    })
    .select("id")
    .single();
  if (error) return saveFailed(error);
  revalidatePath("/", "layout");
  return { ok: true, id: data.id };
}

/** Point a weekday at a different slot. */
export async function setDaySlot(
  phaseId: string,
  dayIndex: number,
  slotId: string,
): Promise<Result> {
  const athlete = await guard();
  if (!athlete) return NO_SESSION;
  if (!ownsSlot(athlete, slotId)) return { ok: false, error: "Sesión no encontrada." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("program_days")
    .upsert(
      { phase_id: phaseId, day_index: dayIndex, slot_id: slotId },
      { onConflict: "phase_id,day_index" },
    );
  if (error) return saveFailed(error);
  queueWatchSync(athlete.userId);
  revalidatePath("/", "layout");
  return { ok: true };
}

/**
 * Two weekdays trade their sessions in one write: the plan is never left
 * with one of them twice, and the watch hears about it once.
 */
export async function swapDays(
  phaseId: string,
  a: number,
  b: number,
): Promise<Result> {
  const athlete = await guard();
  if (!athlete) return NO_SESSION;
  const days = athlete.ctx.days.filter((d) => d.phase_id === phaseId);
  const first = days.find((d) => d.day_index === a);
  const second = days.find((d) => d.day_index === b);
  if (!first || !second) return { ok: false, error: "Ese día no tiene sesión." };

  const supabase = await createClient();
  const { error } = await supabase.from("program_days").upsert(
    [
      { phase_id: phaseId, day_index: a, slot_id: second.slot_id },
      { phase_id: phaseId, day_index: b, slot_id: first.slot_id },
    ],
    { onConflict: "phase_id,day_index" },
  );
  if (error) return saveFailed(error);
  queueWatchSync(athlete.userId);
  revalidatePath("/", "layout");
  return { ok: true };
}

/**
 * Move the whole season N days in one call. The explicit rule this
 * implements: the calendar rules — missed days are lost; moving the
 * plan is a bulk shift, never a re-queue. Logged sessions keep their
 * real dates and the race day does not move.
 */
export async function shiftProgram(days: number): Promise<Result> {
  const athlete = await guard();
  if (!athlete) return NO_SESSION;
  if (!Number.isInteger(days) || days === 0 || Math.abs(days) > 90) {
    return { ok: false, error: "Indica entre 1 y 90 días, hacia delante o atrás." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("shift_program", {
    p_program_id: athlete.ctx.program.id,
    p_days: days,
  });
  if (error) return saveFailed(error);

  queueWatchSync(athlete.userId);
  revalidatePath("/", "layout");
  return { ok: true };
}

/**
 * Nudge one step of the wave. The editor DISPLAYS the phase-resolved
 * wave (phaseEngineConfig), so the write must target the same scope:
 * a phase with its own wave override (F0 today) edits that phase's
 * wave; only phases riding the program default edit programs.wave.
 * Fixed-% phases have no wave to edit at all.
 */
export async function setWaveStep(
  index: number,
  delta: number,
  phaseId?: string,
): Promise<Result> {
  const athlete = await guard();
  if (!athlete) return NO_SESSION;

  // The editor can look at any phase now; the write follows the phase it
  // shows. No id means today's phase, as always.
  const phase = athlete.ctx.phases.find(
    (p) => p.id === (phaseId ?? athlete.placement.phase.id),
  );
  if (phaseId && !phase) return { ok: false, error: "Fase desconocida." };
  if (phase?.progression_mode === "fixed_pct") {
    return {
      ok: false,
      error: "Esta fase va siempre al mismo porcentaje.",
    };
  }
  const phaseWave = (phase?.wave ?? []).map(Number).filter((n) => n > 0);
  const wave = phaseWave.length
    ? phaseWave
    : (athlete.ctx.program.wave ?? []).map(Number);
  if (index < 0 || index >= wave.length) return { ok: false, error: "Esa semana no está en el ciclo." };

  wave[index] = Math.max(
    0.5,
    Math.min(1, Math.round((wave[index] + delta) * 100) / 100),
  );

  const supabase = await createClient();
  const { error } = phaseWave.length
    ? await supabase
        .from("program_phases")
        .update({ wave })
        .eq("id", phase!.id)
    : await supabase
        .from("programs")
        .update({ wave })
        .eq("id", athlete.ctx.program.id);
  if (error) return saveFailed(error);
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Manual RM correction from the Programa screen. */
export async function adjustLiftRm(
  liftId: string,
  deltaKg: number,
): Promise<Result> {
  const athlete = await guard();
  if (!athlete) return NO_SESSION;
  const lift = athlete.ctx.lifts.find((l) => l.id === liftId);
  if (!lift) return { ok: false, error: "Ejercicio no encontrado." };

  const next = Math.max(
    athlete.config.barKg,
    roundToStep(Number(lift.e1rm_kg) + deltaKg, athlete.config.roundingKg),
  );

  const supabase = await createClient();
  const { error } = await supabase
    .from("lifts")
    .update({ e1rm_kg: next })
    .eq("id", liftId);
  if (error) return saveFailed(error);

  await supabase.from("engine_events").insert({
    user_id: athlete.userId,
    program_id: athlete.ctx.program.id,
    lift_id: liftId,
    week: athlete.placement.absoluteWeek,
    kind: "manual_rm",
    title: `${lift.name} · RM ajustada a mano`,
    detail: `${formatWeight(Number(lift.e1rm_kg))} kg → ${formatWeight(next)} kg. Los pesos futuros se recalculan; los ya registrados no cambian.`,
  });

  revalidatePath("/", "layout");
  return { ok: true };
}

/** Record a test result and, when it is an RM re-test, resync the lift. */
export async function recordMeasurement(input: {
  kind: Database["public"]["Enums"]["measurement_kind"];
  takenOn: string;
  label?: string;
  value?: number | null;
  unit?: string;
  liftId?: string | null;
  /** The session whose set this came from, so it is only applied once. */
  sessionId?: string | null;
  notes?: string;
}): Promise<Result> {
  const athlete = await guard();
  if (!athlete) return NO_SESSION;
  const supabase = await createClient();

  const { error } = await supabase.from("measurements").insert({
    user_id: athlete.userId,
    kind: input.kind,
    taken_on: input.takenOn,
    label: input.label ?? "",
    value: input.value ?? null,
    unit: input.unit ?? "",
    notes: input.notes ?? "",
    payload: {
      ...(input.liftId ? { lift_id: input.liftId } : {}),
      ...(input.sessionId ? { session_id: input.sessionId } : {}),
    },
  });
  if (error) return saveFailed(error);

  if (input.kind === "lthr" && input.value) {
    await supabase
      .from("profiles")
      .update({ lthr: Math.round(input.value) })
      .eq("id", athlete.userId);
    await supabase.from("engine_events").insert({
      user_id: athlete.userId,
      program_id: athlete.ctx.program.id,
      week: athlete.placement.absoluteWeek,
      kind: "lthr_test",
      title: `Test de LTHR · ${Math.round(input.value)} ppm`,
      detail: `Zonas recalculadas. Z2 pasa a ${Math.round(input.value * 0.81)}–${Math.round(input.value * 0.89)} ppm.`,
    });
  }

  if (
    input.kind === "rm_estimate" &&
    input.value &&
    input.liftId &&
    athlete.ctx.profile.sync_rm_after_retest
  ) {
    const rounded = roundToStep(input.value, athlete.config.roundingKg);
    const before = athlete.ctx.lifts.find((l) => l.id === input.liftId);
    await supabase
      .from("lifts")
      .update({ e1rm_kg: rounded, penalty: 0, fail_count: 0, hold: false, hold_at_kg: null })
      .eq("id", input.liftId);
    await supabase.from("engine_events").insert({
      user_id: athlete.userId,
      program_id: athlete.ctx.program.id,
      lift_id: input.liftId,
      week: athlete.placement.absoluteWeek,
      kind: "rm_retest",
      title: `Re-test de RM · ${formatWeight(rounded)} kg`,
      detail: `${before ? `${formatWeight(Number(before.e1rm_kg))} kg → ${formatWeight(rounded)} kg. ` : ""}Los pesos salen de la RM nueva y el contador de fallos vuelve a cero.`,
    });
  }

  revalidatePath("/", "layout");
  return { ok: true };
}
