import { WhyWeight } from "@/components/day/why-weight";
import type { PastSession } from "@/lib/data/history";
import { formatDayShort } from "@/lib/domain/calendar";
import { GIF_CREDIT, GIF_CREDIT_URL } from "@/lib/domain/catalog";
import type { ResolvedExercise } from "@/lib/domain/plan";
import { formatWeight } from "@/lib/engine";

/** "97,5 kg · 6 5 6 5", or each set with its load when they differ. */
export function pastSetsLabel(past: PastSession, timed: boolean): string {
  const unit = timed ? "″" : "";
  const loads = new Set(past.sets.map((s) => s.weightKg));
  if (loads.size === 1) {
    const kg = past.sets[0].weightKg;
    const reps = past.sets.map((s) => `${s.value ?? "–"}${unit}`).join(" ");
    return kg == null ? reps : `${formatWeight(kg)} kg · ${reps}`;
  }
  return past.sets
    .map((s) =>
      s.weightKg == null
        ? `${s.value ?? "–"}${unit}`
        : `${formatWeight(s.weightKg)} × ${s.value ?? "–"}`,
    )
    .join(" · ");
}

/** What the weight means on the equipment: one hand's, or each side's plates. */
function loadHint(e: ResolvedExercise, showPlates: boolean): string | null {
  if (e.weightKg == null) return null;
  if (e.equipment === "dumbbell" || e.equipment === "kettlebell") return "por mano";
  if (!showPlates || !e.plates) return null;
  if (e.plates.barOnly) return "la barra sola";
  if (e.plates.perSide.length === 0) return null;
  return `${e.plates.perSide.map(formatWeight).join(" + ")} por lado`;
}

/** What a tap on an exercise opens: how, how it went, and why that weight. */
export function ExerciseDetails({
  exercise,
  past = [],
  targetRir,
  showPlates = true,
  done = false,
}: {
  exercise: ResolvedExercise;
  past?: PastSession[];
  targetRir: string;
  showPlates?: boolean;
  /** Already lifted: what the plan would ask of it now is beside the point. */
  done?: boolean;
}) {
  const hint = loadHint(exercise, showPlates);
  const missingKg = exercise.plates?.remainderKg ?? 0;
  return (
    <>
      {done ? null : (
        <div className="num">
          <p className="text-lead">
            {exercise.schemeLabel} · {exercise.weightLabel}
          </p>
          <p className="mt-1 text-note text-mut">
            {[
              hint,
              exercise.isPrimary ? `RIR ${targetRir}` : null,
              exercise.supersetGroup == null ? null : "en superserie",
              `descanso ${exercise.restLabel}`,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          {missingKg > 0 ? (
            <p className="mt-1 text-note font-bold text-alert">
              Sin disco para {formatWeight(missingKg)} kg por lado
            </p>
          ) : null}
        </div>
      )}
      {exercise.notes ? (
        <p className="mt-3 text-note">{exercise.notes}</p>
      ) : null}
      {exercise.gif ? (
        <figure className="mt-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={exercise.gif}
            alt={`Técnica: ${exercise.name}`}
            width={180}
            height={180}
            className="rounded-lg bg-white"
          />
          <figcaption className="text-small text-mut">
            <a
              href={GIF_CREDIT_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-11 items-center"
            >
              {GIF_CREDIT}
            </a>
          </figcaption>
        </figure>
      ) : null}
      {past.length > 0 ? (
        <section className="mt-4">
          <h3 className="text-name">Las últimas veces</h3>
          <dl className="mt-1 divide-y-2 divide-line">
            {past.slice(0, 4).map((p) => (
              <div key={p.date} className="flex min-h-11 items-center justify-between gap-4 py-2">
                <dt className="num flex-none text-note text-mut">{formatDayShort(p.date)}</dt>
                <dd className="num text-right text-note font-bold">
                  {pastSetsLabel(p, exercise.effort === "seconds")}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}
      {done ? null : <WhyWeight exercise={exercise} />}
    </>
  );
}
