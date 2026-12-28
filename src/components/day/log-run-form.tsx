"use client";

import { useState } from "react";

import { Cta, Field, Problem } from "@/components/ui/kit";
import { cn } from "@/lib/cn";

export interface LoggedRun {
  durationMinutes: number | null;
  distanceKm: number | null;
  avgHr: number | null;
  decouplingPct: number | null;
  perceivedEffort: number | null;
}

/** What `/api/sync` takes: one figure past it would hold the whole queue. */
const LIMITS = {
  minutes: [0, 1000],
  km: [0, 500],
  bpm: [0, 250],
  pct: [-50, 50],
} as const;

/**
 * A typed figure, comma or point. Empty is null: every field is optional.
 * `undefined` is a mistake, not a blank.
 */
export function readNumber(
  value: string,
  kind: keyof typeof LIMITS,
): number | null | undefined {
  const typed = value.trim().replace(",", ".");
  if (!typed) return null;
  const n = Number(typed);
  const [lo, hi] = LIMITS[kind];
  if (!Number.isFinite(n) || n < lo || n > hi) return undefined;
  return kind === "bpm" ? Math.round(n) : n;
}

export const asField = (v: number | null) =>
  v == null ? "" : String(v).replace(".", ",");

/** How hard it felt, 1 to 10. A second tap clears it. */
export function EffortScale({
  value,
  onChange,
}: {
  value: number | null;
  onChange: (next: number | null) => void;
}) {
  return (
    <fieldset>
      <legend className="text-note font-semibold text-mut">
        ¿Cómo de dura? De 1 a 10
      </legend>
      <div className="mt-1.5 grid grid-cols-5 gap-1.5">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={value === n}
            onClick={() => onChange(value === n ? null : n)}
            className={cn(
              "num h-12 rounded-md text-name",
              value === n ? "bg-cta text-on-cta" : "bg-well text-on",
            )}
          >
            {n}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * The figures of a session already marked done: all optional, all writable
 * again later — the watch is often read at home, hours after the tap.
 */
export function LogRunForm({
  logged,
  plannedMinutes,
  withDrift,
  onSave,
}: {
  logged: LoggedRun;
  /** Offered as the duration until there is another one. */
  plannedMinutes: number;
  withDrift: boolean;
  onSave: (run: LoggedRun) => void;
}) {
  const [minutes, setMinutes] = useState(
    asField(logged.durationMinutes ?? (plannedMinutes || null)),
  );
  const [distance, setDistance] = useState(asField(logged.distanceKm));
  const [avgHr, setAvgHr] = useState(asField(logged.avgHr));
  const [drift, setDrift] = useState(asField(logged.decouplingPct));
  const [effort, setEffort] = useState(logged.perceivedEffort);
  const [error, setError] = useState<string | null>(null);

  function submit() {
    const figures = {
      durationMinutes: readNumber(minutes, "minutes"),
      distanceKm: readNumber(distance, "km"),
      avgHr: readNumber(avgHr, "bpm"),
      decouplingPct: readNumber(drift, "pct"),
    };
    const wrong = (
      [
        ["durationMinutes", "la duración"],
        ["distanceKm", "la distancia"],
        ["avgHr", "el pulso"],
        ["decouplingPct", "la deriva"],
      ] as const
    ).find(([key]) => figures[key] === undefined);
    if (wrong) {
      setError(`Revisa ${wrong[1]}: escribe un número o déjalo en blanco.`);
      return;
    }
    onSave({ ...(figures as Omit<LoggedRun, "perceivedEffort">), perceivedEffort: effort });
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="flex flex-col gap-4 pt-2"
    >
      <EffortScale value={effort} onChange={setEffort} />
      <div className="grid grid-cols-2 gap-x-3 gap-y-4">
        <Field
          label="Duración"
          unit="min"
          inputMode="decimal"
          value={minutes}
          onChange={(e) => setMinutes(e.target.value)}
        />
        <Field
          label="Distancia"
          unit="km"
          inputMode="decimal"
          value={distance}
          onChange={(e) => setDistance(e.target.value)}
        />
        <Field
          label="Pulso medio"
          unit="ppm"
          inputMode="numeric"
          value={avgHr}
          onChange={(e) => setAvgHr(e.target.value)}
        />
        {withDrift ? (
          <Field
            label="Deriva del pulso"
            unit="%"
            inputMode="decimal"
            value={drift}
            onChange={(e) => setDrift(e.target.value)}
          />
        ) : null}
      </div>
      {withDrift ? (
        <p className="-mt-1 text-small text-mut">
          La deriva es el desacople (Pa:HR) que da el reloj.
        </p>
      ) : null}
      {error ? <Problem>{error}</Problem> : null}
      <Cta type="submit" className="w-full">
        Guardar
      </Cta>
    </form>
  );
}
