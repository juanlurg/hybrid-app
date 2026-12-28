import { GROUP_LABEL } from "@/components/day-accents";
import type { LoadedAthlete } from "@/lib/data/athlete";
import { type IsoDate } from "@/lib/domain/calendar";
import { groupOf, type SessionGroup } from "@/lib/domain/plan";
import { planWarnings } from "@/lib/domain/plan-rules";
import { createClient } from "@/lib/supabase/server";

export interface PreviewPhase {
  id: string;
  name: string;
  weeks: number;
  startsOn: IsoDate | null;
  emphasis: string;
  /** Monday to Sunday. */
  days: Array<{ group: SessionGroup; title: string; basic: string | null }>;
  warnings: Array<{ title: string; blocking: boolean }>;
}

export interface Preview {
  id: string;
  name: string;
  goal: string;
  startsOn: IsoDate | null;
  phases: PreviewPhase[];
  /** Lifts the plan needs an RM for and the athlete has none yet. */
  newLifts: Array<{ key: string; name: string }>;
  /** Never trained and made here: it can be thrown away. */
  disposable: boolean;
}

/** A plan the athlete has but does not follow, read as phases and days. */
export async function loadPreview(
  athlete: LoadedAthlete,
  programId: string,
): Promise<Preview | null> {
  const supabase = await createClient();
  const [{ data: program }, { count: sessions }] = await Promise.all([
    supabase
      .from("programs")
      .select(
        "id, name, goal, starts_on, source, program_phases(*, program_slots(*, program_exercises(*)), program_days(*))",
      )
      .eq("id", programId)
      .eq("user_id", athlete.userId)
      .eq("is_template", false)
      .eq("is_active", false)
      .maybeSingle(),
    supabase
      .from("sessions")
      .select("id", { count: "exact", head: true })
      .eq("program_id", programId),
  ]);
  if (!program) return null;

  const phases = [...program.program_phases].sort(
    (a, b) => a.position - b.position,
  );
  const tracked = new Set(athlete.ctx.lifts.map((l) => l.key));
  const newLifts = new Map<string, string>();
  for (const e of phases.flatMap((p) =>
    p.program_slots.flatMap((s) => s.program_exercises),
  )) {
    if (e.lift_key && !tracked.has(e.lift_key) && !newLifts.has(e.lift_key)) {
      newLifts.set(e.lift_key, e.name);
    }
  }

  return {
    id: program.id,
    name: program.name,
    goal: program.goal ?? "",
    startsOn: program.starts_on,
    disposable: program.source === "ai" && sessions === 0,
    newLifts: [...newLifts].map(([key, name]) => ({ key, name })),
    phases: phases.map((p) => ({
      id: p.id,
      name: p.name,
      weeks: p.weeks,
      startsOn: p.starts_on,
      emphasis: p.emphasis ?? "",
      days: Array.from({ length: 7 }, (_, dayIndex) => {
        const day = p.program_days.find((d) => d.day_index === dayIndex);
        const slot = p.program_slots.find((s) => s.id === day?.slot_id);
        const group = slot ? groupOf(slot.session_type) : "rest";
        return {
          group,
          title:
            group === "mobility"
              ? GROUP_LABEL.mobility
              : (slot?.title ?? GROUP_LABEL.rest),
          basic:
            slot?.program_exercises.find((e) => e.is_primary)?.name ?? null,
        };
      }),
      // The rules that gate the editor: a blocking one vetoes the start.
      warnings: planWarnings({
        slots: p.program_slots.map((s) => ({
          id: s.id,
          label: s.title,
          sessionType: s.session_type,
        })),
        exercises: p.program_slots.flatMap((s) =>
          s.program_exercises.map((e) => ({
            slotId: s.id,
            sets: e.sets,
            isPrimary: e.is_primary,
          })),
        ),
        days: p.program_days.map((d) => ({
          dayIndex: d.day_index,
          slotId: d.slot_id,
        })),
      }).map((w) => ({ title: w.title, blocking: w.blocking })),
    })),
  };
}
