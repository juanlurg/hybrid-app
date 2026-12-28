"use server";

import { revalidatePath } from "next/cache";

import { loadAthlete } from "@/lib/data/athlete";
import { formatWeight } from "@/lib/engine";
import { createClient, getUser } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";

type ProfileUpdate = Database["public"]["Tables"]["profiles"]["Update"];
type Result = { ok: boolean; error?: string };

/** Only these columns can be written from the screens under Tú. */
const WRITABLE = new Set<keyof ProfileUpdate>([
  "display_name",
  "body_weight_kg",
  "bar_kg",
  "plates_kg",
  "dumbbell_step_kg",
  "pulley_step_kg",
  "kettlebells_kg",
  "available_equipment",
  "rounding_kg",
  "regression_rule",
  "auto_deload",
  "sync_rm_after_retest",
  "inc_lower_kg",
  "inc_upper_kg",
  "target_rir",
  "auto_rest_timer",
  "rest_sound",
  "rest_vibration",
  "keep_screen_awake",
  "show_plate_breakdown",
  "lthr",
]);

export async function updateProfile(patch: ProfileUpdate): Promise<Result> {
  const user = await getUser();
  if (!user) return { ok: false, error: "Sin sesión iniciada." };

  const clean: ProfileUpdate = {};
  for (const [key, value] of Object.entries(patch)) {
    if (WRITABLE.has(key as keyof ProfileUpdate)) {
      (clean as Record<string, unknown>)[key] = value;
    }
  }
  if (Object.keys(clean).length === 0) return { ok: true };

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update(clean)
    .eq("id", user.id);
  if (error) {
    console.error("[profile] save failed", { message: error.message });
    return { ok: false, error: "No se ha podido guardar. Inténtalo otra vez." };
  }

  revalidatePath("/", "layout");
  return { ok: true };
}

/** The RM of a lift, set by hand to exactly what is asked. */
export async function setLiftRm(liftId: string, rmKg: number): Promise<Result> {
  const athlete = await loadAthlete();
  if (!athlete) return { ok: false, error: "Sin sesión iniciada." };
  const lift = athlete.ctx.lifts.find((l) => l.id === liftId);
  if (!lift || !(rmKg > 0)) {
    return { ok: false, error: "No se ha podido guardar. Inténtalo otra vez." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("lifts")
    .update({ e1rm_kg: rmKg })
    .eq("id", liftId);
  if (error) {
    console.error("[profile] rm save failed", { message: error.message });
    return { ok: false, error: "No se ha podido guardar. Inténtalo otra vez." };
  }

  await supabase.from("engine_events").insert({
    user_id: athlete.userId,
    program_id: athlete.ctx.program.id,
    lift_id: liftId,
    week: athlete.placement.absoluteWeek,
    kind: "manual_rm",
    title: `${lift.name} · RM ajustada a mano`,
    detail: `${formatWeight(Number(lift.e1rm_kg))} kg → ${formatWeight(rmKg)} kg. Los pesos futuros se recalculan; los ya registrados no cambian.`,
  });

  revalidatePath("/", "layout");
  return { ok: true };
}

/** Wipe the training history for the active program. Irreversible. */
export async function clearHistory(): Promise<Result> {
  const athlete = await loadAthlete();
  if (!athlete) return { ok: false, error: "Sin sesión iniciada." };
  const supabase = await createClient();

  // set_logs / run_logs cascade from sessions.
  const { error } = await supabase
    .from("sessions")
    .delete()
    .eq("user_id", athlete.userId)
    .eq("program_id", athlete.ctx.program.id);
  if (error) {
    console.error("[profile] wipe failed", { message: error.message });
    return { ok: false, error: "No se ha podido borrar. Inténtalo otra vez." };
  }

  revalidatePath("/", "layout");
  return { ok: true };
}
