"use client";

import { Minus, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Cta, List, Problem, Row } from "@/components/ui/kit";
import { Sheet } from "@/components/ui/sheet";
import { Toast } from "@/components/ui/toast";
import { activateProgram } from "@/lib/actions/onboarding";
import { shiftProgram } from "@/lib/actions/program";
import {
  addDays,
  daysBetween,
  formatDayFull,
  formatDayShort,
  placeDate,
  startOfWeek,
  type IsoDate,
  type PhaseSpan,
} from "@/lib/domain/calendar";

/** `shiftProgram` takes 90 days at most either way. */
const MAX_WEEKS = 12;

export interface SavedPlan {
  id: string;
  name: string;
  startsOn: IsoDate | null;
  endsOn: IsoDate | null;
  /** Something was trained on it. */
  started: boolean;
}

const dayLabel = (iso: IsoDate) => {
  const full = formatDayFull(iso);
  return `el ${full[0].toLowerCase()}${full.slice(1).replace(",", "")}`;
};

function weeksLabel(n: number): string {
  if (n === 0) return "Sin mover";
  const abs = Math.abs(n);
  return `${abs} ${abs === 1 ? "semana" : "semanas"} ${n > 0 ? "después" : "antes"}`;
}

const KEY =
  "flex h-16 w-16 flex-none items-center justify-center rounded-lg bg-well text-on";

/**
 * The season moved in one piece. Whole weeks from a Monday, because the plan
 * counts them so: a start on any other day would mislabel every weekday.
 */
function MovePlan({
  spans,
  raceOn,
  today,
  onClose,
  onDone,
}: {
  spans: PhaseSpan[];
  raceOn: IsoDate | null;
  today: IsoDate;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const [weeks, setWeeks] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const startsOn = spans[0].startsOn;
  const target = addDays(startOfWeek(startsOn), weeks * 7);
  const days = daysBetween(startsOn, target);
  const moved = spans.map((p) => ({
    ...p,
    startsOn: addDays(p.startsOn, days),
  }));
  const last = moved[moved.length - 1];
  const endsOn = addDays(last.startsOn, last.weeks * 7 - 1);
  const now = placeDate(moved, today);

  return (
    <Sheet
      open
      onClose={onClose}
      title="Mover el plan de fecha"
      footer={
        <Cta
          disabled={pending || days === 0}
          onClick={() => {
            setError(null);
            start(async () => {
              const res = await shiftProgram(days);
              if (res.ok) onDone(`El plan empieza ${dayLabel(target)}.`);
              else setError(res.error ?? "No se ha podido mover el plan.");
            });
          }}
        >
          {pending
            ? "Moviendo…"
            : days === 0
              ? "Elige cuánto"
              : "Mover el plan"}
        </Cta>
      }
    >
      <div className="flex items-center gap-2 py-2">
        <button
          type="button"
          aria-label="Una semana antes"
          onClick={() => setWeeks((n) => Math.max(-MAX_WEEKS, n - 1))}
          className={KEY}
        >
          <Minus aria-hidden size={24} strokeWidth={2.75} />
        </button>
        <span role="status" className="num min-w-0 flex-1 text-center text-lead text-balance">
          {weeksLabel(weeks)}
        </span>
        <button
          type="button"
          aria-label="Una semana después"
          onClick={() => setWeeks((n) => Math.min(MAX_WEEKS, n + 1))}
          className={KEY}
        >
          <Plus aria-hidden size={24} strokeWidth={2.75} />
        </button>
      </div>
      <List className="mt-2 border-y-2 border-line">
        <Row title="Empieza" value={dayLabel(target).slice(3)} />
        {now?.date === today ? (
          <Row
            title="Hoy sería"
            sub={now.phase.name}
            value={`semana ${now.week} de ${now.phase.weeks}`}
          />
        ) : null}
        <Row title="Termina" value={formatDayShort(endsOn)} />
      </List>
      <p className="mt-3 text-note text-mut">
        Se mueven todas las fases a la vez. Las sesiones que ya has hecho
        guardan su fecha
        {raceOn
          ? ` y la carrera sigue siendo el ${formatDayShort(raceOn)}`
          : ""}
        .
      </p>
      {raceOn && daysBetween(raceOn, endsOn) > 6 ? (
        <p className="mt-2 text-note font-bold">
          El plan acabaría después de la carrera.
        </p>
      ) : null}
      {error ? <Problem>{error}</Problem> : null}
    </Sheet>
  );
}

/** Back to a plan kept from before, or on to one still to be started. */
function SwitchPlan({
  plans,
  currentName,
  today,
  onClose,
  onDone,
}: {
  plans: SavedPlan[];
  currentName: string;
  today: IsoDate;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const [chosen, setChosen] = useState<SavedPlan | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const dates = (p: SavedPlan) =>
    p.startsOn && p.endsOn
      ? `Del ${formatDayShort(p.startsOn)} ${p.startsOn.slice(0, 4)} al ${formatDayShort(p.endsOn)} ${p.endsOn.slice(0, 4)}`
      : undefined;

  return (
    <Sheet
      open
      onClose={onClose}
      title="Cambiar de plan"
      footer={
        chosen ? (
          <>
            <Cta
              tone="quiet"
              disabled={pending}
              onClick={() => {
                setChosen(null);
                setError(null);
              }}
            >
              Atrás
            </Cta>
            <Cta
              disabled={pending}
              onClick={() => {
                setError(null);
                start(async () => {
                  const res = await activateProgram(chosen.id);
                  if (res.ok) onDone(`Ahora sigues «${chosen.name}».`);
                  else setError(res.error ?? "No se ha podido cambiar de plan.");
                });
              }}
            >
              {pending ? "Cambiando…" : "Cambiar a este"}
            </Cta>
          </>
        ) : undefined
      }
    >
      {chosen ? (
        <>
          <p className="text-lead text-balance">{chosen.name}</p>
          <p className="num mt-1 text-note text-mut">{dates(chosen)}</p>
          <p className="mt-4 text-note">
            Manda desde hoy en tus días y tus pesos. «{currentName}» queda
            guardado con sus sesiones, y tus RM no cambian.
          </p>
          {chosen.endsOn && chosen.endsOn < today ? (
            <p className="mt-2 text-note font-bold">
              Ese plan ya terminó: verás su última semana hasta que lo muevas de
              fecha.
            </p>
          ) : null}
          {error ? <Problem>{error}</Problem> : null}
        </>
      ) : (
        <List>
          {plans.map((p) => (
            <Row
              key={p.id}
              title={p.name}
              sub={p.started ? dates(p) : "Sin empezar"}
              // One never started is read whole first, and may need new RMs.
              {...(p.started
                ? { onClick: () => setChosen(p) }
                : { href: `/generar?plan=${p.id}` })}
            />
          ))}
        </List>
      )}
    </Sheet>
  );
}

/** The two rows that change the season whole, each with its sheet. */
export function PlanTools({
  programName,
  spans,
  raceOn,
  today,
  plans,
}: {
  programName: string;
  spans: PhaseSpan[];
  raceOn: IsoDate | null;
  today: IsoDate;
  /** Every plan but the one in use. */
  plans: SavedPlan[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState<"move" | "switch" | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  function done(text: string) {
    setOpen(null);
    setMessage(text);
    router.refresh();
  }

  return (
    <>
      <Row title="Mover el plan de fecha" onClick={() => setOpen("move")} />
      {plans.length > 0 ? (
        <Row
          title="Cambiar de plan"
          sub={`Ahora sigues «${programName}»`}
          onClick={() => setOpen("switch")}
        />
      ) : null}
      {open === "move" ? (
        <MovePlan
          spans={spans}
          raceOn={raceOn}
          today={today}
          onClose={() => setOpen(null)}
          onDone={done}
        />
      ) : null}
      {open === "switch" ? (
        <SwitchPlan
          plans={plans}
          currentName={programName}
          today={today}
          onClose={() => setOpen(null)}
          onDone={done}
        />
      ) : null}
      <Toast message={message} onDismiss={() => setMessage(null)} />
    </>
  );
}
