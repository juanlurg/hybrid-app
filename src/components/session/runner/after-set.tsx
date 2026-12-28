"use client";

import { linkClass } from "@/components/ui/kit";
import { cn } from "@/lib/cn";
import { weightLabelFor, type ResolvedExercise } from "@/lib/domain/plan";
import type { EngineConfig, RegressionOutcome } from "@/lib/engine";
import { formatWeight, regressionLadder } from "@/lib/engine";

import type { SetEntry } from "./steps";

/** What missing the range changed, in the athlete's words. The weight is the
    engine's own. */
export function missText(outcome: RegressionOutcome): string {
  return outcome.action === "hold"
    ? `Se repite ${formatWeight(outcome.lift.holdAtKg ?? 0)} kg la próxima vez`
    : `La RM baja un ${Math.round(outcome.penaltyApplied * 100)} %`;
}

/** The same, with what the next miss would cost while it still costs nothing. */
function missWarning(outcome: RegressionOutcome, config: EngineConfig): string {
  const next = regressionLadder(config.regressionRule)[
    Math.min(outcome.lift.failCount, 2)
  ];
  return outcome.action === "hold" && next > 0
    ? `${missText(outcome)}. Otro fallo y la RM baja un ${Math.round(next * 100)} %.`
    : missText(outcome);
}

/**
 * What the set just logged leaves behind: a way to correct it, what the
 * miss changed with its undo, and how much was left in the tank.
 */
export function AfterSet({
  exercise,
  setIndex,
  entry,
  miss,
  ask,
  config,
  onCorrect,
  onUndo,
  onRir,
}: {
  exercise: ResolvedExercise;
  setIndex: number;
  entry: SetEntry;
  miss: RegressionOutcome | null;
  /** The exercise that has just been finished, and the RIR noted for it. */
  ask: { exercise: ResolvedExercise; rir: number | null } | null;
  config: EngineConfig;
  onCorrect: () => void;
  onUndo: () => void;
  onRir: (rir: number) => void;
}) {
  const timed = exercise.effort === "seconds";
  const tied = exercise.supersetGroup != null;
  const unit = timed ? "″" : entry.value === 1 ? " rep" : " reps";
  return (
    <>
      <div className="flex min-h-11 items-center justify-between gap-3 pt-2 [@media(max-height:700px)]:pt-0">
        <p className="num min-w-0 text-note font-semibold">
          {/* A superset closes several at once: each goes by its name. */}
          {`${tied ? exercise.name : `Serie ${setIndex + 1}`}: ${entry.value}${unit}`}
          {entry.weightKg
            ? ` con ${weightLabelFor(exercise.loadMode, entry.weightKg)}`
            : ""}
        </p>
        <button type="button" onClick={onCorrect} className={linkClass("flex-none")}>
          Corregir
        </button>
      </div>

      {miss ? (
        <div className="flex items-center justify-between gap-3 border-y-[3px] border-on py-1">
          <p className="num min-w-0 text-note font-bold">{missWarning(miss, config)}</p>
          <button type="button" onClick={onUndo} className={linkClass("flex-none")}>
            Deshacer
          </button>
        </div>
      ) : null}

      {ask ? (
        <fieldset className="pt-3 [@media(max-height:700px)]:pt-1.5">
          <legend className="float-left w-full text-name">
            {tied ? `${ask.exercise.name}: ¿c` : "¿C"}
            {ask.exercise.effort === "seconds"
              ? "uántos segundos te quedaban?"
              : "uántas te quedaban?"}
          </legend>
          <RirChips
            value={ask.rir}
            onPick={onRir}
            className="pt-2.5 [@media(max-height:700px)]:pt-1.5"
          />
        </fieldset>
      ) : null}
    </>
  );
}

/** Reps in reserve, all five answers in sight. */
export function RirChips({
  value,
  onPick,
  className,
}: {
  value: number | null;
  onPick: (rir: number) => void;
  className?: string;
}) {
  return (
    <div className={cn("grid w-full grid-cols-5 gap-2", className)}>
      {[0, 1, 2, 3, 4].map((n) => (
        <button
          key={n}
          type="button"
          aria-pressed={value === n}
          aria-label={n === 4 ? "4 o más" : String(n)}
          onClick={() => onPick(n)}
          className={cn(
            "num flex h-14 items-center justify-center rounded-lg text-[24px] font-extrabold [@media(max-height:700px)]:h-12",
            value === n ? "bg-cta text-on-cta" : "bg-well",
          )}
        >
          {n === 4 ? "4+" : n}
        </button>
      ))}
    </div>
  );
}
