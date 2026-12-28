"use client";

import { useCallback, useOptimistic, useState, useTransition } from "react";

import type { DayTarget } from "@/components/session/start-session-button";
import { Cta, List, Row } from "@/components/ui/kit";
import { Sheet } from "@/components/ui/sheet";
import { Toast } from "@/components/ui/toast";
import { setSessionStatus } from "@/lib/actions/session";
import type { DayState } from "@/lib/data/week";

/**
 * Everything a day can be other than trained: skipped (and unskipped),
 * joined by an extra session, or changed in the plan for good. Skipping asks
 * nothing: the button it came from turns into its undo.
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
  const [shown, show] = useOptimistic(state);
  const [, start] = useTransition();
  const dismiss = useCallback(() => setError(null), []);

  function mark(status: "skipped" | "planned") {
    setOpen(false);
    setError(null);
    start(async () => {
      show(status);
      try {
        const res = await setSessionStatus({ ...day, status });
        if (!res.ok) setError("No se ha podido guardar. Inténtalo otra vez.");
      } catch {
        setError("Sin conexión. Inténtalo cuando vuelva la red.");
      }
    });
  }

  return (
    <>
      {shown === "skipped" ? (
        <Cta tone="quiet" onClick={() => mark("planned")}>
          Deshacer
        </Cta>
      ) : (
        <Cta tone="quiet" onClick={() => setOpen(true)}>
          Cambiar
        </Cta>
      )}
      <Sheet open={open} onClose={() => setOpen(false)} title={day.title}>
        <List>
          {canSkip && (shown === "planned" || shown === "missed") ? (
            <Row
              title={isToday ? "Hoy no puedo" : "No voy a poder"}
              sub="Queda como saltada y el plan sigue igual."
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
            sub="Días y ejercicios, para toda la fase."
            href={editHref}
          />
        </List>
      </Sheet>
      <Toast message={error} onDismiss={dismiss} />
    </>
  );
}
