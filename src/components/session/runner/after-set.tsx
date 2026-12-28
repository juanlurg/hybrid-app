"use client";

import { linkClass } from "@/components/ui/kit";
import { cn } from "@/lib/cn";
import { weightLabelFor, type ResolvedExercise } from "@/lib/domain/plan";
import type { RegressionOutcome } from "@/lib/engine";
import { formatWeight } from "@/lib/engine";

import type { SetEntry } from "./steps";

/** What missing the range changed, in the athlete's words. The weight is the
    engine's own. */
export function missText(outcome: RegressionOutcome): string {
  return outcome.action === "hold"
    ? `Se repite ${formatWeight(outcome.lift.holdAtKg ?? 0)} kg la próxima vez`
    : `La RM baja un ${Math.round(outcome.penaltyApplied * 100)} %`;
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
  onCorrect: () => void;
  onUndo: () => void;
  onRir: (rir: number) => void;
}) {
  const timed = exercise.effort === "seconds";
  const unit = timed ? "″" : entry.value === 1 ? " rep" : " reps";
  return (
    <>
      <div className="flex min-h-11 items-center justify-between gap-3 pt-2 [@media(max-height:700px)]:pt-0">
        <p className="num min-w-0 truncate text-note font-semibold">
          {`Serie ${setIndex + 1}: ${entry.value}${unit}`}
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
          <p className="num min-w-0 text-note font-bold">{missText(miss)}</p>
          <button type="button" onClick={onUndo} className={linkClass("flex-none")}>
            Deshacer
          </button>
        </div>
      ) : null}

      {ask ? (
        <fieldset className="pt-3 [@media(max-height:700px)]:pt-1.5">
          <legend className="float-left w-full text-name">
            {ask.exercise === exercise ? "¿C" : `${ask.exercise.name}: ¿c`}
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
