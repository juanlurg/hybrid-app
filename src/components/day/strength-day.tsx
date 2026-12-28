import { Check, ChevronRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { loadMobility } from "@/app/(app)/movilidad/load-block";
import { DayActions } from "@/components/day/day-actions";
import { DayExtras, DayNotes } from "@/components/day/day-notes";
import { StateMark } from "@/components/day/day-band";
import type { DayProps } from "@/components/day/day-screen";
import { ExerciseDetails } from "@/components/day/exercise-details";
import { HistoryWriter } from "@/components/session/history-writer";
import { Figure, Title } from "@/components/ui/kit";
import { SheetButton } from "@/components/ui/sheet";
import { cn } from "@/lib/cn";
import type { LoadedAthlete } from "@/lib/data/athlete";
import { loadExerciseHistory } from "@/lib/data/history";
import type { WeekDay } from "@/lib/data/week";
import { formatDayFull } from "@/lib/domain/calendar";
import {
  groupSupersets,
  weightLabelFor,
  type ResolvedExercise,
} from "@/lib/domain/plan";
import { formatWeight } from "@/lib/engine";
import { createClient } from "@/lib/supabase/server";

/** One exercise of the day: what is asked or, once it is done, what was lifted. */
interface Line {
  id: string;
  name: string;
  sets: string;
  weightKg: number | null;
  weightLabel: string;
  isPrimary: boolean;
  supersetGroup: number | null;
  /** The plan's own exercise; null once the plan has moved on from it. */
  exercise: ResolvedExercise | null;
}

function plannedLine(e: ResolvedExercise): Line {
  return {
    id: e.id,
    name: e.name,
    sets: `${e.schemeLabel}${e.breakdown?.isHeld ? " · peso congelado" : ""}`,
    weightKg: e.weightKg,
    weightLabel: e.weightLabel,
    isPrimary: e.isPrimary,
    supersetGroup: e.supersetGroup,
    exercise: e,
  };
}

/**
 * What a closed session really lifted. The plan resolves with today's RM and
 * today's accessory loads, so for a day already done its weights would lie.
 */
async function liftedLines(
  athlete: LoadedAthlete,
  { day, session }: WeekDay,
): Promise<{ lines: Line[]; sets: number }> {
  const supabase = await createClient();
  const { data: logs } = await supabase
    .from("set_logs")
    .select("program_exercise_id, exercise_name, weight_kg, reps, seconds")
    .eq("session_id", session!.id)
    .order("position")
    .order("set_index");

  const lines = new Map<string, NonNullable<typeof logs>>();
  for (const l of logs ?? []) {
    const key = `${l.program_exercise_id} ${l.exercise_name}`;
    lines.set(key, [...(lines.get(key) ?? []), l]);
  }
  const lifted = [...lines].map(([key, sets]) => {
    const row = athlete.ctx.exercises.find((e) => e.id === sets[0].program_exercise_id);
    const loads = sets.flatMap((s) => (s.weight_kg == null ? [] : [Number(s.weight_kg)]));
    const weightKg = loads.length > 0 ? Math.max(...loads) : null;
    const timed = sets.some((s) => s.seconds != null);
    return {
      id: key,
      name: sets[0].exercise_name,
      sets: sets.map((s) => s.reps ?? s.seconds ?? "–").join(" ") + (timed ? "″" : ""),
      weightKg,
      weightLabel: weightLabelFor(
        // Swapped since: the row's own load mode is the new exercise's.
        row?.name === sets[0].exercise_name
          ? row.load_mode
          : weightKg == null
            ? "bodyweight"
            : "fixed",
        weightKg,
      ),
      isPrimary: row?.is_primary ?? false,
      supersetGroup: row?.superset_group ?? null,
      exercise: day.exercises.find((e) => e.id === row?.id) ?? null,
    };
  });
  return { lines: lifted, sets: logs?.length ?? 0 };
}

/**
 * Work outside the season files under its real date, where no plan day looks.
 * What the previewed day itself holds, months ago, says nothing of today.
 */
async function trainedToday(athlete: LoadedAthlete, item: WeekDay): Promise<WeekDay> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("sessions")
    .select("id, status, duration_seconds")
    .eq("user_id", athlete.userId)
    .eq("scheduled_on", athlete.today)
    .eq("slot_id", item.day.slot!.id)
    .maybeSingle();
  if (!data) return { ...item, session: null, state: "planned" };
  return {
    ...item,
    session: { id: data.id, status: data.status, durationSeconds: data.duration_seconds },
    state: data.status,
  };
}

/** The activation is the first group of the mobility block, ticked today. */
async function activationDone(athlete: LoadedAthlete): Promise<boolean> {
  const { items, completed } = await loadMobility(athlete, athlete.today);
  return items
    .filter((i) => i.groupName === items[0].groupName)
    .every((i) => completed.includes(i.slug));
}

/**
 * A strength day at a glance: the warm-up as step zero, the basics large,
 * the rest one line each, supersets tied by a bar. Every row opens what is
 * behind it; only the button starts anything.
 */
export async function StrengthDay(props: DayProps) {
  const { athlete, view, outOfSeason } = props;
  const item = outOfSeason ? await trainedToday(athlete, props.item) : props.item;
  const { day, isToday, state, session } = item;
  const { profile, exercises } = athlete.ctx;
  const closed = state === "done" || state === "partial";
  const now = isToday || outOfSeason;

  const [history, logged, warm] = await Promise.all([
    loadExerciseHistory(
      await createClient(),
      athlete.userId,
      exercises,
      day.exercises.map((e) => e.id),
    ),
    closed || state === "in_progress" ? liftedLines(athlete, item) : null,
    now && !closed ? activationDone(athlete) : false,
  ]);
  const lifted = closed && logged ? logged.lines : [];
  const lines = lifted.length > 0 ? lifted : day.exercises.map(plannedLine);
  const basics = lines.filter((l) => l.isPrimary);
  const rest = groupSupersets(
    lines.filter((l) => !l.isPrimary),
    (l) => l.supersetGroup,
  );

  /** The row whole is the target, as long as the plan still knows it. */
  const row = (line: Line, className: string, label: ReactNode) =>
    line.exercise ? (
      <SheetButton key={line.id} title={line.name} className={className} label={label}>
        <ExerciseDetails
          exercise={line.exercise}
          past={history[line.exercise.id]}
          targetRir={profile.target_rir}
          showPlates={profile.show_plate_breakdown}
          done={lifted.length > 0}
        />
      </SheetButton>
    ) : (
      <div key={line.id} className={className}>
        {label}
      </div>
    );

  const minutes = session?.durationSeconds
    ? Math.round(session.durationSeconds / 60)
    : null;

  return (
    <>
      {/* Kept on the device, so a session started with no signal still
          shows what each exercise went at the last time. */}
      {outOfSeason || view.days.some((d) => d.isToday) ? (
        <HistoryWriter history={history} />
      ) : null}

      <div className="column flex-1 pb-4">
        <Title
          over={[
            formatDayFull(day.date),
            closed ? null : `${day.estimatedMinutes}′`,
            day.optional ? "opcional" : null,
          ]
            .filter(Boolean)
            .join(" · ")}
          under={
            logged ? (
              <span className="num flex items-center gap-2 text-name text-on">
                <StateMark state={state} size={22} />
                {[
                  state === "done"
                    ? "Hecha"
                    : closed
                      ? "Hecha en parte"
                      : "A medias",
                  closed && minutes ? `${minutes}′` : null,
                  // None here means they are still on the device.
                  state !== "done" && logged.sets > 0
                    ? `${logged.sets} de ${day.totalSets} series`
                    : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            ) : null
          }
        >
          {day.title}
        </Title>

        <DayNotes {...props} item={item} />
        <DayExtras {...props} />

        {now && !closed && state !== "skipped" ? (
          <Link
            href="/movilidad?activacion=1"
            className="k-mobility mt-5 flex min-h-12 items-center justify-between rounded-lg bg-tab px-4 text-[18px] font-bold text-on-tab"
          >
            Activación
            <span className="num flex items-center gap-1">
              {warm ? "Hecha" : "5′"}
              {warm ? (
                <Check aria-hidden size={20} strokeWidth={3} />
              ) : (
                <ChevronRight aria-hidden size={20} strokeWidth={2.75} />
              )}
            </span>
          </Link>
        ) : null}

        <div className="mt-3">
          {basics.map((line) =>
            row(
              line,
              "flex min-h-[68px] w-full items-center justify-between gap-3 py-1 text-left",
              <>
                <span className="min-w-0">
                  <span className="block text-lead">{line.name}</span>
                  <span className="num mt-0.5 block text-note text-mut">{line.sets}</span>
                </span>
                {line.weightKg == null ? (
                  <span className="flex-none text-name">{line.weightLabel}</span>
                ) : (
                  <Figure value={formatWeight(line.weightKg)} unit="kg" className="flex-none" />
                )}
              </>,
            ),
          )}
        </div>

        <div className="mt-2">
          {rest.map((group) => (
            <div
              key={group[0].id}
              className={cn(
                group.length > 1 &&
                  "relative before:absolute before:inset-y-2.5 before:-left-3 before:w-[5px] before:rounded-full before:bg-fig",
              )}
            >
              {group.length > 1 ? (
                <span className="sr-only">Sin descanso entre estos ejercicios:</span>
              ) : null}
              {group.map((line) =>
                row(
                  line,
                  "grid min-h-12 w-full grid-cols-[1fr_auto_auto] items-center gap-3 py-1 text-left",
                  <>
                    <span className="text-[18px] leading-tight font-semibold">{line.name}</span>
                    <span className="num text-note whitespace-nowrap text-mut">{line.sets}</span>
                    <span className="num min-w-[74px] text-right text-[18px] font-extrabold whitespace-nowrap">
                      {line.weightLabel}
                    </span>
                  </>,
                ),
              )}
            </div>
          ))}
        </div>
      </div>

      <DayActions {...props} item={item} />
    </>
  );
}
