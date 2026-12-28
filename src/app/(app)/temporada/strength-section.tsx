import { ChevronRight } from "lucide-react";
import Link from "next/link";

import { linkClass, List, Row, Section } from "@/components/ui/kit";
import { SheetButton } from "@/components/ui/sheet";
import { formatWeight } from "@/lib/engine";

import type { LiftProgress } from "./lifts";
import { Trend } from "./trend";

const setLabel = (best: { weightKg: number; reps: number }) =>
  `${formatWeight(best.weightKg)} kg × ${best.reps}`;

/** What is behind a basic: its line with figures, its best set, its RM. */
function LiftDetail({ lift, best, trend }: LiftProgress) {
  const drawn = trend.filter((v) => v != null);
  const penalty = Number(lift.penalty ?? 0);
  return (
    <>
      {drawn.length > 1 ? (
        <figure className="mt-2">
          <Trend values={trend} width={346} height={110} className="w-full" />
          <figcaption>
            <span className="num flex justify-between text-name">
              <span>{formatWeight(drawn[0]!)} kg</span>
              <span>{formatWeight(drawn[drawn.length - 1]!)} kg</span>
            </span>
            <span className="mt-1 block text-note text-mut">
              Tu serie más pesada de cada cuatro semanas, desde que empezó la
              temporada.
            </span>
          </figcaption>
        </figure>
      ) : null}
      <List className="mt-3">
        {best ? (
          <Row
            title="Mejor serie"
            sub={best.on}
            value={<span className="text-name text-on">{setLabel(best)}</span>}
            href={`/sesion/${best.sessionId}/resumen`}
          />
        ) : null}
        <Row
          title="Tu RM"
          sub={
            penalty > 0
              ? `Recortada un ${Math.round(penalty * 100)} % por los fallos`
              : "De ella salen tus pesos"
          }
          value={
            <span className="text-name text-on">
              {formatWeight(Number(lift.e1rm_kg))} kg
            </span>
          }
        />
        {lift.hold && lift.hold_at_kg != null ? (
          <Row
            title="Peso congelado"
            sub="Hasta que completes todas las series"
            value={
              <span className="text-name text-on">
                {formatWeight(Number(lift.hold_at_kg))} kg
              </span>
            }
          />
        ) : null}
      </List>
      <Link
        href={`/tu/pesos?lift=${encodeURIComponent(lift.key)}`}
        className={linkClass("mt-2")}
      >
        Cómo cambian los pesos
      </Link>
    </>
  );
}

/** Each basic with the best it has been lifted and where it is heading. */
export function StrengthSection({ lifts }: { lifts: LiftProgress[] }) {
  // Before the first set there is only the RM the weights start from.
  const untrained = lifts.every((l) => !l.best);
  return (
    <Section
      kind="strength"
      title="Más fuerza"
      right={untrained ? "Tu RM" : "Mejor serie"}
    >
      <List>
        {lifts.map((l) => (
          <div key={l.lift.id}>
            <SheetButton
              title={l.lift.name}
              className="flex min-h-15 w-full items-center gap-3 py-2 text-left"
              label={
                <>
                  <span className="min-w-0 flex-1 text-name">
                    {l.lift.name}
                  </span>
                  <Trend
                    values={l.trend}
                    width={56}
                    height={32}
                    className="h-8 w-14 flex-none text-fig"
                  />
                  <span className="num min-w-[100px] flex-none text-right text-name whitespace-nowrap">
                    {l.best ? (
                      <>
                        <span className="text-fig">
                          {formatWeight(l.best.weightKg)}
                        </span>
                        <span className="text-note font-semibold text-mut">
                          {" "}
                          kg × {l.best.reps}
                        </span>
                      </>
                    ) : untrained ? (
                      <>
                        <span className="text-fig">
                          {formatWeight(Number(l.lift.e1rm_kg))}
                        </span>
                        <span className="text-note font-semibold text-mut">
                          {" "}
                          kg
                        </span>
                      </>
                    ) : (
                      <span className="text-note font-semibold text-mut">
                        sin series
                      </span>
                    )}
                  </span>
                  <ChevronRight
                    aria-hidden
                    size={20}
                    strokeWidth={2.5}
                    className="-mr-1 -ml-1.5 flex-none text-mut"
                  />
                </>
              }
            >
              <LiftDetail {...l} />
            </SheetButton>
          </div>
        ))}
      </List>
    </Section>
  );
}
