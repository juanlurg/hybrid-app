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
    const reps = past.sets.map((s) => `${s.value ?? "—"}${unit}`).join(" ");
    return kg == null ? reps : `${formatWeight(kg)} kg · ${reps}`;
  }
  return past.sets
    .map((s) =>
      s.weightKg == null
        ? `${s.value ?? "—"}${unit}`
        : `${formatWeight(s.weightKg)}×${s.value ?? "—"}`,
    )
    .join(" · ");
}

/** What a tap on an exercise opens: how, how it went, and why that weight. */
export function ExerciseDetails({
  exercise,
  past = [],
  targetRir,
}: {
  exercise: ResolvedExercise;
  past?: PastSession[];
  targetRir: string;
}) {
  const facts = [
    exercise.schemeLabel,
    exercise.weightLabel,
    exercise.isPrimary ? `RIR ${targetRir}` : null,
    `descanso ${exercise.restLabel}`,
  ].filter(Boolean);
  return (
    <>
      <p className="num text-note font-semibold text-mut">{facts.join(" · ")}</p>
      {exercise.notes ? (
        <p className="mt-3 text-name font-medium">{exercise.notes}</p>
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
          <figcaption className="mt-1 text-small text-mut">
            <a href={GIF_CREDIT_URL} target="_blank" rel="noreferrer">
              {GIF_CREDIT}
            </a>
          </figcaption>
        </figure>
      ) : null}
      {past.length > 0 ? (
        <section className="mt-5">
          <h3 className="text-name">Las últimas veces</h3>
          <dl className="mt-1 divide-y-2 divide-line">
            {past.slice(0, 4).map((p) => (
              <div key={p.date} className="flex min-h-11 items-center justify-between gap-3">
                <dt className="num text-note text-mut">{formatDayShort(p.date)}</dt>
                <dd className="num text-right text-note font-bold">
                  {pastSetsLabel(p, exercise.effort === "seconds")}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}
      <WhyWeight exercise={exercise} />
    </>
  );
}
