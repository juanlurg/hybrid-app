"use client";

import { useState, useTransition } from "react";

import type { DayTarget } from "@/components/session/start-session-button";
import { Cta, List, Problem, Row } from "@/components/ui/kit";
import { Sheet } from "@/components/ui/sheet";
import { setSessionStatus } from "@/lib/actions/session";
import type { DayState } from "@/lib/data/week";

/**
 * Everything a day can be other than trained: skipped (and unskipped),
 * joined by an extra session, or changed in the plan for good.
 */
export function DayMenu({
  day,
  state,
  canSkip,
  isToday,
  extraOn,
  editHref,
}: {
  day: DayTarget;
  state: DayState;
  canSkip: boolean;
  isToday: boolean;
  /** The date an extra session would file under; null on a day to come. */
  extraOn: string | null;
  editHref: string;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function mark(status: "skipped" | "planned") {
    setError(null);
    start(async () => {
      try {
        const res = await setSessionStatus({ ...day, status });
        if (res.ok) setOpen(false);
        else setError(res.error ?? "No se ha podido guardar.");
      } catch {
        setError("Sin conexión. Inténtalo cuando vuelva la red.");
      }
    });
  }

  if (state === "skipped") {
    return (
      <div>
        <Cta tone="quiet" disabled={pending} onClick={() => mark("planned")}>
          Deshacer
        </Cta>
        {error ? <Problem>{error}</Problem> : null}
      </div>
    );
  }

  return (
    <>
      <Cta tone="quiet" onClick={() => setOpen(true)}>
        Cambiar
      </Cta>
      <Sheet open={open} onClose={() => setOpen(false)} title={day.title}>
        <List>
          {canSkip && (state === "planned" || state === "missed") ? (
            <Row
              title={isToday ? "Hoy no puedo" : "No voy a poder"}
              sub="Queda como saltada. Puedes deshacerlo."
              onClick={() => mark("skipped")}
              chevron={false}
            />
          ) : null}
          {extraOn ? (
            <Row
              title="Apuntar otra cosa"
              sub="Rodillo, bici, caminata. Fuera del plan."
              href={`/extra/${extraOn}`}
            />
          ) : null}
          <Row
            title="Cambiar el plan"
            sub="Mover días o cambiar ejercicios en toda la fase."
            href={editHref}
          />
        </List>
        {error ? <Problem>{error}</Problem> : null}
      </Sheet>
    </>
  );
}
