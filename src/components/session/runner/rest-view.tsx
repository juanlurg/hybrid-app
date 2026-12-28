"use client";

import type { ReactNode } from "react";

import { PlateBar } from "@/components/plate-bar";
import type { RestState } from "@/components/session/rest-timer";
import { Cta } from "@/components/ui/kit";
import { cn } from "@/lib/cn";
import { weightLabelFor, type ResolvedExercise } from "@/lib/domain/plan";
import { formatWeight, plateBreakdown, type EngineConfig } from "@/lib/engine";

import { targetLabel } from "./steps";

/**
 * Between two sets: the clock, what the last one left to say or ask, and
 * the next one ready to load. The colour drains with the time, but only
 * behind the clock — nothing to tap or read ever has the edge across it.
 */
export function RestView({
  rest,
  over,
  next,
  nextSet,
  changes,
  weightKg,
  config,
  showPlates,
  children,
  onExtend,
  onContinue,
}: {
  /** Null once it ran out, or when the athlete runs no clock. */
  rest: RestState | null;
  /** It ran out with something still to answer. */
  over: boolean;
  next: ResolvedExercise;
  /** 1-based. */
  nextSet: number;
  /** The next set belongs to another exercise. */
  changes: boolean;
  weightKg: number | null;
  config: EngineConfig;
  showPlates: boolean;
  /** `AfterSet`: the set just done. */
  children: ReactNode;
  onExtend: () => void;
  onContinue: () => void;
}) {
  const load =
    showPlates && next.plates && weightKg != null
      ? plateBreakdown(weightKg, config)
      : null;
  const left = rest?.left ?? 0;
  const drained = rest || over ? (1 - left / (rest?.total ?? 1)) * 100 : 0;
  const clock =
    rest || over
      ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`
      : null;

  // Behind, the digits have lost their hue: in dark that is what drains.
  const face = (ink: string) => (
    <div className="column flex h-full flex-col justify-center [container-type:size]">
      <p className="text-name text-mut">{over ? "Descanso terminado" : "Descanso"}</p>
      <p
        className={cn(
          "num mt-4 -ml-[0.03em] leading-[0.8] font-extrabold tracking-[-0.055em] whitespace-nowrap",
          ink,
        )}
        style={{ fontSize: `min(210px, ${clock ? 53 : 47}cqw, calc((100cqh - 60px) * 1.2))` }}
      >
        {clock ?? "Libre"}
      </p>
    </div>
  );

  return (
    <>
      {/* Only a phone on its side has anything to scroll here. */}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <div className="relative min-h-[112px] flex-1 overflow-hidden" role="timer">
          <div aria-hidden={drained < 50} className="k-inverse absolute inset-x-0 top-0 bottom-px bg-field text-on">
            {face("text-on")}
          </div>
          <div
            aria-hidden={drained >= 50}
            className="absolute inset-0 bg-field transition-[clip-path] duration-1000 ease-linear"
            style={{ clipPath: `inset(${drained}% 0 0 0)` }}
          >
            {face("text-fig")}
          </div>
          {/* In dark both grounds are near-black: the edge is what falls. */}
          {rest ? (
            <div
              aria-hidden
              className="absolute inset-x-0 -mt-px h-[3px] bg-fig transition-[top] duration-1000 ease-linear"
              style={{ top: `${drained}%` }}
            />
          ) : null}
        </div>

        <div className="column flex-none">
          {children}
          <section className="pt-4 pb-3 [@media(max-height:700px)]:pt-2 [@media(max-height:700px)]:pb-1">
            <p className="text-note font-semibold text-mut">
              {changes ? "Ahora viene" : `Serie ${nextSet} de ${next.sets}`}
            </p>
            <h1 className="mt-1 text-head text-balance text-fig [@media(max-height:700px)]:text-lead">
              {next.name}
            </h1>
            <p className="num mt-1.5 text-[24px] leading-tight font-bold [@media(max-height:700px)]:mt-0.5 [@media(max-height:700px)]:text-[20px]">
              {weightKg != null && weightKg > 0
                ? `${weightLabelFor(next.loadMode, weightKg)} × ${targetLabel(next)}`
                : `${targetLabel(next)}${next.effort === "seconds" ? "" : " reps"}`}
            </p>
            {load ? (
              <PlateBar
                perSide={load.perSide}
                className="mt-2.5 -ml-[22px] h-[78px] [@media(max-height:760px)]:mt-1.5 [@media(max-height:760px)]:h-12"
              />
            ) : null}
            {load && load.remainderKg > 0 ? (
              <p className="num mt-1 text-note font-semibold">
                Sin disco para {formatWeight(load.remainderKg)} kg por lado
              </p>
            ) : null}
          </section>
        </div>
      </div>

      <div className="mx-auto flex w-full max-w-[600px] flex-none gap-2.5 px-[22px] pt-1 pb-[calc(16px+var(--safe-bottom))] [@media(max-height:700px)]:pb-[calc(10px+var(--safe-bottom))]">
        {rest ? (
          <Cta tone="quiet" className="num" onClick={onExtend}>
            +30 s
          </Cta>
        ) : null}
        <Cta onClick={onContinue}>Seguir</Cta>
      </div>
    </>
  );
}
