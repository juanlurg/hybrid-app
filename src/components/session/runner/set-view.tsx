"use client";

import { Minus, Plus } from "lucide-react";
import { useState } from "react";

import { PlateBar } from "@/components/plate-bar";
import { Cta, linkClass } from "@/components/ui/kit";
import { cn } from "@/lib/cn";
import type { Equipment } from "@/lib/engine";
import type { ResolvedExercise } from "@/lib/domain/plan";
import { formatWeight, plateBreakdown, type EngineConfig } from "@/lib/engine";

import { keyOf, type LogMap } from "./steps";
import { weightFigure, WeightInput, WeightKey } from "./weight";

const HELD_BY: Partial<Record<Equipment, string>> = {
  barbell: "En la barra",
  dumbbell: "Por mano",
  kettlebell: "Por mano",
  pulley: "En la polea",
  machine: "En la máquina",
};

/** A line of what comes after this set. */
export interface NextLine {
  /** "Seguido" is the superset partner: no rest in between. */
  when: "Luego" | "Seguido" | "Después";
  name: string;
  detail?: string;
}

/**
 * One set and nothing else: what it is, the weight as the largest thing on
 * the screen, how to load it, what comes after, and the reps "Hecho" logs.
 * It never scrolls upright; the weight takes whatever height is left.
 */
export function SetView({
  exercise,
  logs,
  setIndex,
  weightKg,
  reps,
  targetRir,
  config,
  showPlates,
  correcting,
  line,
  next,
  onDetails,
  onCorrect,
  onWeight,
  onReps,
  onPickReps,
  onDone,
}: {
  exercise: ResolvedExercise;
  logs: LogMap;
  /** The set at hand; equals `exercise.sets` when they are all done. */
  setIndex: number;
  weightKg: number | null;
  /** What "Hecho" logs. Null until the athlete counts: max-rep sets. */
  reps: number | null;
  targetRir: string;
  config: EngineConfig;
  showPlates: boolean;
  /** A session already closed: today's prescription says nothing about it. */
  correcting: boolean;
  /** The one thing to know about this set, if there is one. */
  line: { text: string; strong?: boolean; onUndo?: () => void } | null;
  next: NextLine[];
  onDetails: () => void;
  onCorrect: (setIndex: number) => void;
  onWeight: (kg: number) => void;
  onReps: (reps: number) => void;
  onPickReps: () => void;
  onDone: () => void;
}) {
  const [typing, setTyping] = useState(false);
  const timed = exercise.effort === "seconds";
  const step = timed ? 5 : 1;
  const complete = setIndex >= exercise.sets;

  // A belt or a dip station starts from no kilos at all and can take some.
  const canAdd = exercise.loadMode === "weighted_bodyweight";
  const unloaded = weightKg == null || (canAdd && weightKg === 0);
  const byFeel = weightKg == null && exercise.loadMode === "rpe";
  const stepsFrom = weightKg ?? (canAdd ? 0 : null);
  const load =
    exercise.plates && weightKg != null ? plateBreakdown(weightKg, config) : null;
  const heldBy =
    canAdd && weightKg
      ? "De lastre"
      : weightKg == null
        ? null
        : exercise.equipment
          ? HELD_BY[exercise.equipment]
          : null;
  const caption = [
    !complete && !correcting && exercise.weightKg != null && weightKg !== exercise.weightKg
      ? `Tocaban ${formatWeight(exercise.weightKg)} kg`
      : null,
    load && load.remainderKg > 0
      ? `Sin disco para ${formatWeight(load.remainderKg)} kg por lado`
      : null,
  ].filter(Boolean);

  return (
    <>
      <div className="column flex min-h-0 flex-1 flex-col [@media(max-height:500px)]:overflow-y-auto">
        <div className="relative flex-none pt-4 [@media(max-height:700px)]:pt-2.5">
          <h1 className="text-head text-balance text-fig [@media(max-height:700px)]:line-clamp-2 [@media(max-height:700px)]:text-lead">
            {exercise.name}
          </h1>
          <div className="flex min-h-11 items-center justify-between gap-3">
            <p className="num text-name">
              {exercise.schemeLabel}
              {exercise.isPrimary ? ` · RIR ${targetRir}` : null}
            </p>
            {/* The whole heading opens it. */}
            <button
              type="button"
              onClick={onDetails}
              className="text-note font-bold underline decoration-2 underline-offset-4 after:absolute after:inset-0"
            >
              Detalles
            </button>
          </div>
        </div>

        <div className="flex flex-none gap-1.5">
          {Array.from({ length: exercise.sets }, (_, i) => {
            const entry = logs[keyOf(exercise.id, i)];
            const slot =
              "num flex h-12 min-w-0 flex-1 items-center justify-center rounded-md whitespace-nowrap [@media(max-height:700px)]:h-11";
            if (entry) {
              return (
                <button
                  key={i}
                  type="button"
                  aria-label={`Corregir la serie ${i + 1}: ${entry.value}${
                    entry.missed ? `, por debajo de ${exercise.repMin}` : ""
                  }`}
                  onClick={() => onCorrect(i)}
                  className={cn(
                    slot,
                    "text-[22px] font-extrabold",
                    entry.missed ? "bg-alert text-field" : "bg-cta text-on-cta",
                  )}
                >
                  {entry.value}
                  {timed ? "″" : ""}
                </button>
              );
            }
            const current = i === setIndex;
            return (
              <div
                key={i}
                aria-current={current ? "step" : undefined}
                className={cn(
                  slot,
                  "text-note font-bold",
                  current ? "inset-ring-3 inset-ring-fig" : "inset-ring-2 inset-ring-mut",
                )}
              >
                {current ? (exercise.sets > 4 ? i + 1 : `Serie ${i + 1}`) : null}
              </div>
            );
          })}
        </div>

        {line ? (
          <div className="mt-2 flex min-h-7 flex-none items-center justify-between gap-3">
            <p
              className={cn(
                "num line-clamp-2 min-w-0 text-note",
                line.strong ? "font-bold" : "text-mut",
              )}
            >
              {line.text}
            </p>
            {line.onUndo ? (
              <button
                type="button"
                onClick={line.onUndo}
                className={linkClass("flex-none")}
              >
                Deshacer
              </button>
            ) : null}
          </div>
        ) : null}

        <div className="flex min-h-0 flex-1 flex-col justify-center py-2 [container-type:size] [@media(max-height:500px)]:min-h-28 [@media(max-height:500px)]:flex-none">
          {typing || !unloaded ? (
            <Giant
              key={typing ? "typing" : "figure"}
              exercise={exercise}
              weightKg={weightKg}
              typing={typing}
              config={config}
              onTap={complete ? undefined : () => setTyping(true)}
              onCommit={(kg) => {
                setTyping(false);
                if (kg != null) onWeight(kg);
              }}
            />
          ) : (
            <div>
              <p className="text-title text-fig [@media(max-height:700px)]:text-figure">
                {byFeel ? "A sensación" : "Peso corporal"}
              </p>
              {byFeel ? (
                <button
                  type="button"
                  onClick={() => setTyping(true)}
                  className={linkClass("mt-1 text-name")}
                >
                  Apuntar los kilos
                </button>
              ) : exercise.notes ? (
                <p className="mt-2 line-clamp-3 text-note text-mut">{exercise.notes}</p>
              ) : null}
            </div>
          )}
        </div>
        {caption.length ? (
          <p className="num flex-none pb-1.5 text-note font-bold">{caption.join(" · ")}</p>
        ) : null}

        {stepsFrom != null ? (
          <div
            className={cn(
              "flex flex-none items-center justify-between gap-3",
              load && showPlates
                ? "-ml-[22px] h-[124px] [@media(max-height:760px)]:h-[78px]"
                : "h-16",
            )}
          >
            {load && showPlates ? (
              <PlateBar perSide={load.perSide} className="h-full flex-1" />
            ) : (
              <span className="text-lead">{heldBy}</span>
            )}
            {complete ? null : (
              <div className="flex flex-none gap-2">
                {stepsFrom > 0 ? (
                  <WeightKey
                    exercise={exercise}
                    weightKg={stepsFrom}
                    direction={-1}
                    config={config}
                    onChange={onWeight}
                  />
                ) : null}
                <WeightKey
                  exercise={exercise}
                  weightKg={stepsFrom}
                  direction={1}
                  config={config}
                  onChange={onWeight}
                />
              </div>
            )}
          </div>
        ) : null}

        {/* On a short screen a line each: the detail that does not fit whole
            wraps out of sight, never the name. */}
        <dl className="flex-none space-y-0.5 pt-3 pb-3 [@media(max-height:700px)]:pt-1.5 [@media(max-height:700px)]:pb-2">
          {next.map((n) => (
            <div key={n.name} className="flex items-start gap-2 leading-[22px]">
              <dt className="w-[68px] flex-none text-[16px] text-mut">{n.when}</dt>
              <dd
                className={cn(
                  "num min-w-0 flex-1 [@media(max-height:700px)]:flex [@media(max-height:700px)]:h-[22px] [@media(max-height:700px)]:flex-wrap [@media(max-height:700px)]:overflow-hidden",
                  n.detail
                    ? "text-[18px] [@media(max-height:700px)]:text-[16px]"
                    : "text-[16px]",
                )}
              >
                <span className="mr-2 inline-block max-w-full font-bold [@media(max-height:700px)]:truncate">{n.name}</span>
                {n.detail ? (
                  <span className="flex-none text-[16px] font-semibold whitespace-nowrap">
                    {n.detail}
                  </span>
                ) : null}
              </dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="k-inverse mx-auto w-full max-w-[600px] flex-none rounded-t-2xl bg-field px-4 pt-4 pb-[calc(16px+var(--safe-bottom))] text-on [@media(max-height:700px)]:pt-3 [@media(max-height:700px)]:pb-[calc(10px+var(--safe-bottom))] [@media(max-height:500px)]:flex [@media(max-height:500px)]:gap-4">
        {complete ? null : (
          <div className="flex items-center justify-between px-1 pb-3.5 [@media(max-height:700px)]:pb-2.5 [@media(max-height:500px)]:flex-1 [@media(max-height:500px)]:pb-0">
            <RepKey
              label={timed ? `Menos ${step} segundos` : "Una menos"}
              hidden={reps == null}
              disabled={reps != null && reps <= step}
              onClick={() => reps != null && onReps(reps - step)}
            >
              <Minus aria-hidden size={30} strokeWidth={3.25} />
            </RepKey>
            <button
              type="button"
              aria-label={
                reps == null
                  ? "Elegir cuántas"
                  : `${reps} ${timed ? "segundos" : "reps"}, elegir otras`
              }
              onClick={onPickReps}
              className="num flex min-h-16 flex-1 items-baseline justify-center gap-2 text-fig [@media(max-height:700px)]:min-h-14"
            >
              {reps == null ? (
                <span className="self-center text-head">¿Cuántas?</span>
              ) : (
                <>
                  <span className="text-[88px] leading-[0.8] font-extrabold tracking-[-0.05em] [@media(max-height:700px)]:text-[68px]">
                    {reps}
                  </span>
                  <span className="text-[21px] font-semibold text-mut">
                    {timed ? "segundos" : reps === 1 ? "rep" : "reps"}
                  </span>
                </>
              )}
            </button>
            <RepKey
              label={timed ? `Más ${step} segundos` : "Una más"}
              hidden={reps == null}
              onClick={() => reps != null && onReps(reps + step)}
            >
              <Plus aria-hidden size={30} strokeWidth={3.25} />
            </RepKey>
          </div>
        )}
        <div className="flex [@media(max-height:500px)]:flex-1">
          <Cta
            onClick={onDone}
            className="min-h-[72px] text-[28px] [@media(max-height:700px)]:min-h-16 [@media(max-height:700px)]:text-[24px]"
          >
            {complete ? "Seguir" : "Hecho"}
          </Cta>
        </div>
      </div>
    </>
  );
}

function RepKey({
  label,
  hidden,
  disabled,
  onClick,
  children,
}: {
  label: string;
  hidden: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "flex h-[68px] w-[68px] flex-none items-center justify-center rounded-full bg-well disabled:opacity-40 [@media(max-height:700px)]:h-14 [@media(max-height:700px)]:w-14",
        hidden && "invisible",
      )}
    >
      {children}
    </button>
  );
}

/** The weight, as large as the room it is given in both directions. */
function Giant({
  exercise,
  weightKg,
  typing,
  config,
  onTap,
  onCommit,
}: {
  exercise: ResolvedExercise;
  weightKg: number | null;
  typing: boolean;
  config: EngineConfig;
  onTap?: () => void;
  onCommit: (kg: number | null) => void;
}) {
  const text = typing ? "0000" : weightFigure(exercise, weightKg ?? 0);
  // Gabarito's tabular digits at this tracking; the comma is narrow.
  const ems = [...text].reduce((n, c) => n + (c === "," ? 0.25 : c === "+" ? 0.6 : 0.5), 0.04);
  const size = {
    fontSize: `min(230px, calc((100cqw - 44px) / ${ems.toFixed(2)}), 122cqh)`,
  };
  const face = "leading-[0.8] font-extrabold tracking-[-0.055em] whitespace-nowrap";
  return (
    <div className="flex items-baseline gap-2 text-fig">
      {typing ? (
        <WeightInput
          autoFocus
          exercise={exercise}
          weightKg={weightKg}
          config={config}
          onCommit={onCommit}
          className={cn(face, "w-full flex-1 text-fig")}
          style={{ ...size, height: "0.95em" }}
        />
      ) : (
        <button
          type="button"
          disabled={!onTap}
          aria-label={`${text} kg, escribir otro peso`}
          onClick={onTap}
          className={cn("num relative -ml-[0.03em] after:absolute after:-inset-2", face)}
          style={size}
        >
          {/* The digits' own box is taller than they are: only the button's
              takes taps, or it would cover the sets above. */}
          <span className="pointer-events-none">{text}</span>
        </button>
      )}
      <span className="flex-none text-[30px] leading-none font-bold tracking-[-0.02em]">
        kg
      </span>
    </div>
  );
}
