import Link from "next/link";

import { linkClass } from "@/components/ui/kit";
import type { ResolvedExercise } from "@/lib/domain/plan";
import { formatWeight } from "@/lib/engine";

/**
 * The sum behind a basic's weight, read off the engine's own breakdown —
 * nothing is worked out here.
 */
export function WhyWeight({ exercise }: { exercise: ResolvedExercise }) {
  const b = exercise.breakdown;
  if (!b) return null;
  const terms: Array<[string, string]> = [
    ["Tu RM", `${formatWeight(b.e1rmKg)} kg`],
  ];
  if (b.penalty > 0) {
    terms.push(["Recorte por fallos", `−${Math.round(b.penalty * 100)} %`]);
  }
  if (b.cycleBumpKg > 0) {
    terms.push([
      b.cycle === 2 ? "1 ciclo completado" : `${b.cycle - 1} ciclos completados`,
      `+${formatWeight(b.cycleBumpKg)} kg`,
    ]);
  }
  terms.push([
    b.isDeload ? "Semana de descarga" : "Esta semana",
    `× ${Math.round(b.waveFactor * 100)} %`,
  ]);

  return (
    <section className="mt-5">
      <h3 className="text-name">¿Por qué {exercise.weightLabel}?</h3>
      <dl className="mt-1 divide-y-2 divide-line">
        {terms.map(([label, value]) => (
          <div key={label} className="flex min-h-11 items-center justify-between gap-3">
            <dt className="text-note text-mut">{label}</dt>
            <dd className="num text-name">{value}</dd>
          </div>
        ))}
        <div className="flex min-h-12 items-center justify-between gap-3">
          <dt className="text-note text-mut">
            De {formatWeight(b.roundingKg)} en {formatWeight(b.roundingKg)} kg
          </dt>
          <dd className="num text-lead">{formatWeight(b.uncappedKg)} kg</dd>
        </div>
      </dl>
      <p className="mt-2 text-note text-mut">
        {b.isHeld
          ? `Congelado en ${exercise.weightLabel} tras un fallo. Vuelve a subir cuando completes todas las series.`
          : "Si una serie se queda por debajo de las reps, el peso se repite en vez de subir."}
      </p>
      {exercise.liftKey ? (
        <Link
          href={`/tu/pesos?lift=${encodeURIComponent(exercise.liftKey)}`}
          className={linkClass("mt-1")}
        >
          Cómo cambian los pesos
        </Link>
      ) : null}
    </section>
  );
}
