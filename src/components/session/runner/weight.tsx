"use client";

import { useState } from "react";

import { cn } from "@/lib/cn";
import type { ResolvedExercise } from "@/lib/domain/plan";
import {
  formatWeight,
  loadableWeight,
  nextLoadableWeight,
  type EngineConfig,
} from "@/lib/engine";

/** "105", "+12,5" — added load keeps its sign, so it never reads as the bar. */
export function weightFigure(ex: ResolvedExercise, kg: number): string {
  return `${ex.loadMode === "weighted_bodyweight" ? "+" : ""}${formatWeight(kg)}`;
}

/** The kilos, typed. The athlete proposes a number and `loadableWeight`
    snaps it to what the equipment can rack. */
export function WeightInput({
  exercise,
  weightKg,
  config,
  onCommit,
  className,
  style,
  autoFocus,
}: {
  exercise: ResolvedExercise;
  weightKg: number | null;
  config: EngineConfig;
  /** Null when nothing usable was typed. */
  onCommit: (kg: number | null) => void;
  className?: string;
  style?: React.CSSProperties;
  autoFocus?: boolean;
}) {
  const [draft, setDraft] = useState(
    weightKg == null ? "" : formatWeight(weightKg),
  );
  return (
    <input
      autoFocus={autoFocus}
      inputMode="decimal"
      value={draft}
      placeholder="0"
      aria-label="Peso en kg"
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        const typed = Number.parseFloat(draft.trim().replace(",", "."));
        const kg = typed > 0 ? loadableWeight(typed, exercise.equipment, config) : 0;
        const landed = kg > 0 ? kg : null;
        const shown = landed ?? weightKg;
        setDraft(shown == null ? "" : formatWeight(shown));
        onCommit(landed);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
      className={cn("num min-w-0 bg-transparent text-on outline-none", className)}
      style={style}
    />
  );
}

/** One rackable notch down or up, labelled with the jump it really makes. */
export function WeightKey({
  exercise,
  weightKg,
  direction,
  config,
  onChange,
  className,
}: {
  exercise: ResolvedExercise;
  weightKg: number;
  direction: 1 | -1;
  config: EngineConfig;
  onChange: (kg: number) => void;
  className?: string;
}) {
  const next = nextLoadableWeight(weightKg, direction, exercise.equipment, config);
  const jump = Math.abs(next - weightKg);
  const sign = direction > 0 ? "+" : "−";
  return (
    <button
      type="button"
      disabled={jump === 0}
      aria-label={`${direction > 0 ? "Subir" : "Bajar"} a ${formatWeight(next)} kg`}
      onClick={() => onChange(next)}
      className={cn(
        "num h-14 min-w-16 flex-none rounded-md bg-well px-2 text-name font-extrabold disabled:opacity-40",
        className,
      )}
    >
      {jump === 0 ? sign : `${sign}${formatWeight(jump)}`}
    </button>
  );
}
