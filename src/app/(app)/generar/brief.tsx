"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { ActionBar, Chip, Cta, Problem } from "@/components/ui/kit";
import { rebuildProgram } from "@/lib/actions/ai";
import { addDays, formatDayShort, type IsoDate } from "@/lib/domain/calendar";

const GOALS = [
  { label: "Media maratón", text: "Correr una media maratón el " },
  { label: "Ganar fuerza", text: "Ganar fuerza sin dejar de correr." },
  {
    label: "Volver de una lesión",
    text: "Volver poco a poco después de una lesión de ",
  },
] as const;

const STEPS = 3;
const MONDAYS_AHEAD = 6;

const fieldClass =
  "mt-5 block w-full resize-none rounded-lg bg-well p-4 text-name font-medium text-on";

/** What the season is for, in three questions. The gym is already known. */
export function Brief({
  firstMonday,
  currentName,
}: {
  firstMonday: IsoDate;
  currentName: string;
}) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [goal, setGoal] = useState("");
  const [days, setDays] = useState(5);
  const [limits, setLimits] = useState("");
  const [startsOn, setStartsOn] = useState(firstMonday);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const mondays = Array.from({ length: MONDAYS_AHEAD }, (_, i) =>
    addDays(firstMonday, i * 7),
  );

  function prepare() {
    setError(null);
    start(async () => {
      try {
        const res = await rebuildProgram({
          brief: [
            goal.trim(),
            `Puedo entrenar ${days} días a la semana.`,
            limits.trim(),
          ]
            .filter(Boolean)
            .join("\n"),
          startsOn,
        });
        if (res.ok && res.preview) {
          router.push(`/generar?plan=${res.preview.programId}`);
        } else {
          setError(res.error ?? "No se ha podido preparar el plan.");
        }
      } catch {
        setError("Sin conexión. Inténtalo cuando vuelva la red.");
      }
    });
  }

  if (pending) {
    return (
      <div role="status" className="column flex-1 pt-6">
        <h2 className="text-head text-balance">Preparando tu temporada</h2>
        <p className="mt-3 text-note text-mut">
          Tarda alrededor de un minuto. No cierres esta pantalla.
        </p>
      </div>
    );
  }

  return (
    <>
      <div className="column flex-1 pt-6 pb-6">
        <p className="num text-note font-semibold text-mut">
          {step + 1} de {STEPS}
        </p>
        {step === 0 ? (
          <>
            <h2 className="mt-1 text-head text-balance">
              ¿Qué quieres conseguir?
            </h2>
            <textarea
              key="goal"
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              rows={4}
              placeholder="Bajar de 1 h 45 en la media del 25 de abril"
              aria-label="Qué quieres conseguir"
              className={fieldClass}
            />
            <div className="mt-3 flex flex-wrap gap-2">
              {GOALS.map((g) => (
                <Chip key={g.label} onClick={() => setGoal(g.text)}>
                  {g.label}
                </Chip>
              ))}
            </div>
          </>
        ) : step === 1 ? (
          <>
            <h2 className="mt-1 text-head text-balance">
              ¿Cuántos días puedes entrenar?
            </h2>
            <div className="mt-5 grid grid-cols-5 gap-2">
              {[2, 3, 4, 5, 6].map((n) => (
                <Chip
                  key={n}
                  active={days === n}
                  onClick={() => setDays(n)}
                  className="num h-16 text-lead"
                >
                  {n}
                </Chip>
              ))}
            </div>
            <p className="mt-3 text-note text-mut">
              Cuenta los de una semana normal, no los de la mejor.
            </p>
            <textarea
              key="limits"
              value={limits}
              onChange={(e) => setLimits(e.target.value)}
              rows={3}
              placeholder="Molestias, viajes, días que no puedes"
              aria-label="Algo más que deba saber"
              className={fieldClass}
            />
          </>
        ) : (
          <>
            <h2 className="mt-1 text-head text-balance">
              ¿Qué lunes empiezas?
            </h2>
            <div className="mt-5 grid grid-cols-3 gap-2">
              {mondays.map((m) => (
                <Chip
                  key={m}
                  active={startsOn === m}
                  onClick={() => setStartsOn(m)}
                  className="num h-14 px-2"
                >
                  {formatDayShort(m)}
                </Chip>
              ))}
            </div>
            <p className="mt-5 text-note text-mut">
              Primero ves el plan entero. Hasta que lo empieces sigues con «
              {currentName}».
            </p>
          </>
        )}
        {error ? <Problem>{error}</Problem> : null}
      </div>
      <ActionBar>
        {step > 0 ? (
          <Cta tone="quiet" onClick={() => setStep(step - 1)}>
            Atrás
          </Cta>
        ) : null}
        <Cta
          disabled={goal.trim().length < 10}
          onClick={() => (step < STEPS - 1 ? setStep(step + 1) : prepare())}
        >
          {step < STEPS - 1 ? "Siguiente" : "Preparar el plan"}
        </Cta>
      </ActionBar>
    </>
  );
}
