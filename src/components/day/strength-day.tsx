import { ChevronRight } from "lucide-react";
import Link from "next/link";

import { DayActions } from "@/components/day/day-actions";
import { DayNotes } from "@/components/day/day-notes";
import type { DayProps } from "@/components/day/day-screen";
import { ExerciseDetails } from "@/components/day/exercise-details";
import { HistoryWriter } from "@/components/session/history-writer";
import { Figure, Title } from "@/components/ui/kit";
import { SheetButton } from "@/components/ui/sheet";
import { cn } from "@/lib/cn";
import { loadExerciseHistory } from "@/lib/data/history";
import { formatDayFull } from "@/lib/domain/calendar";
import type { ResolvedExercise } from "@/lib/domain/plan";
import { formatWeight } from "@/lib/engine";
import { createClient } from "@/lib/supabase/server";

/** Neighbours that share a superset come back as one group. */
function groupSupersets(exercises: ResolvedExercise[]): ResolvedExercise[][] {
  const groups: ResolvedExercise[][] = [];
  for (const e of exercises) {
    const last = groups.at(-1);
    if (last && e.supersetGroup != null && last[0].supersetGroup === e.supersetGroup) {
      last.push(e);
    } else {
      groups.push([e]);
    }
  }
  return groups;
}

/**
 * A strength day at a glance: the warm-up as step zero, the basics large,
 * the rest one line each, supersets tied by a bar. Every row opens what is
 * behind it; only the button starts anything.
 */
export async function StrengthDay({ athlete, view, item, outOfSeason }: DayProps) {
  const { day, isToday, state } = item;
  const { ctx } = athlete;
  const basics = day.exercises.filter((e) => e.isPrimary);
  const groups = groupSupersets(day.exercises.filter((e) => !e.isPrimary));

  const history = await loadExerciseHistory(
    await createClient(),
    athlete.userId,
    ctx.exercises,
    day.exercises.map((e) => e.id),
  );
  const details = (e: ResolvedExercise) => (
    <ExerciseDetails
      exercise={e}
      past={history[e.id]}
      targetRir={ctx.profile.target_rir}
    />
  );

  return (
    <>
      {/* Kept on the device, so a session started with no signal still
          shows what each exercise went at the last time. */}
      {isToday || outOfSeason ? <HistoryWriter history={history} /> : null}

      <div className="column flex-1 pb-4">
        <Title over={`${formatDayFull(day.date)} · ${day.estimatedMinutes}′`}>
          {day.title}
        </Title>

        <DayNotes athlete={athlete} view={view} item={item} outOfSeason={outOfSeason} />

        {isToday && (state === "planned" || state === "in_progress") ? (
          <Link
            href="/movilidad?activacion=1"
            className="k-mobility mt-5 flex min-h-12 items-center justify-between rounded-lg bg-tab px-4 text-[18px] font-bold text-on-tab"
          >
            Activación
            <span className="num flex items-center gap-1">
              5′
              <ChevronRight aria-hidden size={20} strokeWidth={2.75} />
            </span>
          </Link>
        ) : null}

        <div className="mt-3">
          {basics.map((e) => (
            <SheetButton
              key={e.id}
              title={e.name}
              className="flex min-h-[68px] w-full items-center justify-between gap-3 text-left"
              label={
                <>
                  <span className="min-w-0">
                    <span className="block text-lead">{e.name}</span>
                    <span className="num mt-0.5 block text-note text-mut">
                      {e.schemeLabel}
                      {e.breakdown?.isHeld ? " · peso congelado" : ""}
                    </span>
                  </span>
                  {e.weightKg == null ? (
                    <span className="flex-none text-name">{e.weightLabel}</span>
                  ) : (
                    <Figure value={formatWeight(e.weightKg)} unit="kg" />
                  )}
                </>
              }
            >
              {details(e)}
            </SheetButton>
          ))}
        </div>

        <div className="mt-2">
          {groups.map((group) => (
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
              {group.map((e) => (
                <SheetButton
                  key={e.id}
                  title={e.name}
                  className="grid min-h-12 w-full grid-cols-[1fr_auto_auto] items-center gap-3 py-1 text-left"
                  label={
                    <>
                      <span className="text-[18px] leading-tight font-semibold">
                        {e.name}
                      </span>
                      <span className="num text-note whitespace-nowrap text-mut">
                        {e.schemeLabel}
                      </span>
                      <span className="num min-w-[74px] text-right text-[18px] font-extrabold whitespace-nowrap">
                        {e.weightLabel}
                      </span>
                    </>
                  }
                >
                  {details(e)}
                </SheetButton>
              ))}
            </div>
          ))}
        </div>
      </div>

      <DayActions athlete={athlete} view={view} item={item} outOfSeason={outOfSeason} />
    </>
  );
}
