"use client";

import { useState, useTransition } from "react";

import { Cta, linkClass, Problem } from "@/components/ui/kit";
import { recordMeasurement } from "@/lib/actions/program";
import { formatWeight } from "@/lib/engine";

/**
 * The one way a re-test reaches the engine: the athlete reads the number
 * and takes it, or leaves it. With `syncs` off it is only filed, and the RM
 * stays where it was.
 */
export function RetestButton({
  liftId,
  liftName,
  rmKg,
  currentKg,
  takenOn,
  sessionId,
  syncs,
}: {
  liftId: string;
  liftName: string;
  /** Already at the rounding step: the RM the lift would take. */
  rmKg: number;
  /** The RM in use, to offer staying on it. */
  currentKg?: number;
  takenOn: string;
  sessionId?: string;
  /** profiles.sync_rm_after_retest */
  syncs: boolean;
}) {
  const [pending, start] = useTransition();
  const [choice, setChoice] = useState<"taken" | "left" | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (choice === "taken") {
    return (
      <p role="status" className="num mt-4 text-name">
        {syncs
          ? `Hecho. Tu RM de ${liftName.toLowerCase()} es ${formatWeight(rmKg)} kg.`
          : "Guardada. Tu RM no cambia."}
      </p>
    );
  }
  if (choice === "left" && currentKg != null) {
    return (
      <div className="mt-4 flex items-center justify-between gap-3">
        <p role="status" className="num text-name">
          Sigues con {formatWeight(currentKg)} kg.
        </p>
        <button type="button" onClick={() => setChoice(null)} className={linkClass()}>
          Cambiar
        </button>
      </div>
    );
  }

  return (
    <>
      <div className="mt-4 flex gap-2.5">
        <Cta
          className="num"
          disabled={pending}
          onClick={() =>
            start(async () => {
              setError(null);
              try {
                const res = await recordMeasurement({
                  kind: "rm_estimate",
                  takenOn,
                  label: liftName,
                  value: rmKg,
                  unit: "kg",
                  liftId,
                  sessionId,
                });
                if (res.ok) setChoice("taken");
                else setError(res.error ?? "No se ha podido guardar.");
              } catch {
                setError("Sin conexión. Inténtalo cuando vuelva la red.");
              }
            })
          }
        >
          {pending
            ? "Guardando…"
            : syncs
              ? `Usar ${formatWeight(rmKg)}`
              : "Guardar la prueba"}
        </Cta>
        {currentKg != null ? (
          <Cta
            tone="quiet"
            className="num"
            disabled={pending}
            onClick={() => setChoice("left")}
          >
            Seguir con {formatWeight(currentKg)}
          </Cta>
        ) : null}
      </div>
      {error ? <Problem>{error}</Problem> : null}
    </>
  );
}
