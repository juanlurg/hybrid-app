"use client";

import { Minus, Plus } from "lucide-react";
import { useState } from "react";

import { formatWeight } from "@/lib/engine";

import { parseDecimal } from "./edit-row";

const KEY =
  "flex h-16 w-16 flex-none items-center justify-center rounded-lg bg-well text-on";

/** A large number nudged with − and +, or typed over. */
export function NumberInput({
  value,
  onChange,
  step,
  settle,
  unit,
  label,
}: {
  value: number;
  onChange: (value: number) => void;
  step: number;
  /** Where a typed or nudged number lands: its bounds and its step. */
  settle: (value: number) => number;
  unit: string;
  /** What it is, for the screen reader: "la RM". */
  label: string;
}) {
  // What is being typed, kept as typed ("97," is on its way to "97,5").
  const [draft, setDraft] = useState<string | null>(null);

  const land = (next: number) => {
    setDraft(null);
    onChange(settle(next));
  };

  // Off the step, the first nudge lands on the one next to it.
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        aria-label={`Bajar ${label}`}
        onClick={() => land(settle(value) < value ? value : value - step)}
        className={KEY}
      >
        <Minus aria-hidden size={24} strokeWidth={2.75} />
      </button>
      <label className="num flex h-16 min-w-0 flex-1 items-center justify-center gap-1 rounded-lg bg-well focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-on">
        <input
          aria-label={`${label}, en ${unit}`}
          inputMode="decimal"
          autoComplete="off"
          value={draft ?? formatWeight(value)}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => {
            setDraft(e.target.value);
            const typed = parseDecimal(e.target.value);
            if (typed != null) onChange(typed);
          }}
          onBlur={() => land(value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
          // The ring is on the whole key: the global one, unlayered, would
          // draw a second box in here and beat a utility.
          style={{
            width: `${Math.max(1, (draft ?? formatWeight(value)).length)}ch`,
            outline: "none",
          }}
          className="max-w-[5ch] bg-transparent text-center text-[40px] leading-none font-extrabold tracking-[-0.03em]"
        />
        <span className="text-note font-bold">{unit}</span>
      </label>
      <button
        type="button"
        aria-label={`Subir ${label}`}
        onClick={() => land(settle(value) > value ? value : value + step)}
        className={KEY}
      >
        <Plus aria-hidden size={24} strokeWidth={2.75} />
      </button>
    </div>
  );
}
