"use client";

import { Check, Minus, Plus } from "lucide-react";
import { useState } from "react";

import { Cta, List, Row } from "@/components/ui/kit";
import { cn } from "@/lib/cn";
import {
  groupSupersets,
  weightLabelFor,
  type ResolvedExercise,
} from "@/lib/domain/plan";
import { nextLoadableWeight, type EngineConfig } from "@/lib/engine";

import { RirChips } from "./after-set";
import { NoteField } from "./finish-view";
import { countDone, type LogMap, type SetEntry } from "./steps";
import { WeightInput } from "./weight";

/** The counts worth a key of their own, a little past both ends of the range. */
function countOptions(ex: ResolvedExercise): number[] {
  if (ex.effort === "seconds") {
    const top = Math.ceil((ex.repMax + 15) / 5) * 5;
    return Array.from({ length: top / 5 }, (_, i) => (i + 1) * 5);
  }
  const top = ex.repMax + (ex.effort === "amrap" ? 8 : 2);
  const low = top <= 15 ? 1 : Math.max(1, ex.repMin - 6);
  return Array.from({ length: top - low + 1 }, (_, i) => low + i);
}

/** Any count in one tap. */
export function CountGrid({
  exercise,
  value,
  onPick,
}: {
  exercise: ResolvedExercise;
  value: number | null;
  onPick: (n: number) => void;
}) {
  return (
    <div className="grid grid-cols-5 gap-2 pt-2">
      {countOptions(exercise).map((n) => (
        <button
          key={n}
          type="button"
          aria-pressed={n === value}
          onClick={() => onPick(n)}
          className={cn(
            "num h-14 rounded-lg text-[24px] font-extrabold",
            n === value ? "bg-cta text-on-cta" : "bg-well",
          )}
        >
          {n}
        </button>
      ))}
    </div>
  );
}

/** One logged set, put right: its kilos, its reps, its reserve, or gone. */
export function CorrectSet({
  exercise,
  entry,
  config,
  onSave,
  onDelete,
}: {
  exercise: ResolvedExercise;
  entry: SetEntry;
  config: EngineConfig;
  onSave: (entry: SetEntry) => void;
  onDelete: () => void;
}) {
  const [draft, setDraft] = useState(entry);
  const timed = exercise.effort === "seconds";
  const step = timed ? 5 : 1;
  const key =
    "flex h-14 w-14 flex-none items-center justify-center rounded-md bg-well disabled:opacity-40";
  const figure = "num text-center text-head";
  const moveKg = (direction: 1 | -1) =>
    setDraft({
      ...draft,
      weightKg: nextLoadableWeight(
        draft.weightKg ?? 0,
        direction,
        exercise.equipment,
        config,
      ),
    });

  return (
    <>
      {exercise.loadMode === "bodyweight" ? null : (
        <div className="flex min-h-18 items-center gap-2">
          <span className="flex-1 text-name">Kilos</span>
          <button
            type="button"
            aria-label="Menos kilos"
            disabled={!draft.weightKg}
            onClick={() => moveKg(-1)}
            className={key}
          >
            <Minus aria-hidden size={24} strokeWidth={3} />
          </button>
          <WeightInput
            key={draft.weightKg ?? "none"}
            exercise={exercise}
            weightKg={draft.weightKg}
            config={config}
            onCommit={(kg) => setDraft({ ...draft, weightKg: kg ?? draft.weightKg })}
            className={cn(figure, "h-14 w-28 rounded-md")}
          />
          <button
            type="button"
            aria-label="Más kilos"
            onClick={() => moveKg(1)}
            className={key}
          >
            <Plus aria-hidden size={24} strokeWidth={3} />
          </button>
        </div>
      )}
      <div className="flex min-h-18 items-center gap-2">
        <span className="flex-1 text-name">{timed ? "Segundos" : "Reps"}</span>
        <button
          type="button"
          aria-label={timed ? "Menos segundos" : "Menos reps"}
          disabled={draft.value <= step}
          onClick={() => setDraft({ ...draft, value: draft.value - step })}
          className={key}
        >
          <Minus aria-hidden size={24} strokeWidth={3} />
        </button>
        <span className={cn(figure, "w-28")}>{draft.value}</span>
        <button
          type="button"
          aria-label={timed ? "Más segundos" : "Más reps"}
          onClick={() => setDraft({ ...draft, value: draft.value + step })}
          className={key}
        >
          <Plus aria-hidden size={24} strokeWidth={3} />
        </button>
      </div>
      <p className="pt-2 text-name">Te quedaban</p>
      {/* A second tap takes it back: the reserve is never owed. */}
      <RirChips
        value={draft.rir}
        onPick={(rir) => setDraft({ ...draft, rir: draft.rir === rir ? null : rir })}
        className="pt-2.5"
      />
      <div className="-mx-1.5 flex gap-2.5 pt-6">
        <Cta tone="quiet" className="text-alert" onClick={onDelete}>
          Borrar
        </Cta>
        <Cta
          onClick={() =>
            onSave({ ...draft, missed: draft.value < exercise.repMin })
          }
        >
          Guardar
        </Cta>
      </div>
    </>
  );
}

/** Everything the session holds, supersets tied. A tap goes to it. */
export function SessionList({
  exercises,
  logs,
  current,
  weightAt,
  onJump,
}: {
  exercises: ResolvedExercise[];
  logs: LogMap;
  /** The one up; null once everything is done. */
  current: ResolvedExercise | null;
  weightAt: (ex: ResolvedExercise) => number | null;
  onJump: (ex: ResolvedExercise) => void;
}) {
  return (
    <div>
      {groupSupersets(exercises, (e) => e.supersetGroup).map((group) => (
        <div
          key={group[0].id}
          className={cn(
            group.length > 1 &&
              "relative before:absolute before:inset-y-2.5 before:-left-3 before:w-[5px] before:rounded-full before:bg-on",
          )}
        >
          {group.length > 1 ? (
            <span className="sr-only">Sin descanso entre estos ejercicios:</span>
          ) : null}
          {group.map((e) => {
            const done = countDone(logs, e);
            return (
              <button
                key={e.id}
                type="button"
                aria-current={e.id === current?.id ? "step" : undefined}
                onClick={() => onJump(e)}
                className={cn(
                  "grid min-h-13 w-full grid-cols-[1fr_auto_auto] items-center gap-3 rounded-md py-1.5 text-left",
                  e.id === current?.id && "-mx-2.5 w-[calc(100%+20px)] bg-well px-2.5",
                )}
              >
                <span
                  className={cn(
                    "text-[18px] leading-tight",
                    e.id === current?.id ? "font-extrabold" : "font-semibold",
                  )}
                >
                  {e.name}
                </span>
                <span className="num text-note whitespace-nowrap text-mut">
                  {e.loadMode === "bodyweight"
                    ? "sin peso"
                    : weightLabelFor(e.loadMode, weightAt(e))}
                </span>
                <span className="num flex min-w-10 items-center justify-end text-[18px] font-extrabold">
                  {done >= e.sets ? (
                    <Check aria-label="Hecho" size={22} strokeWidth={3.5} />
                  ) : (
                    `${done}/${e.sets}`
                  )}
                </span>
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}

/** Leaving halfway: come back to it, or close it with what there is. */
export function LeaveSession({
  done,
  total,
  closing,
  note,
  onNote,
  pending,
  onPause,
  onClosing,
  onFinish,
}: {
  done: number;
  total: number;
  /** Past the choice, into closing it early. */
  closing: boolean;
  note: string;
  onNote: (note: string) => void;
  pending: boolean;
  onPause: () => void;
  onClosing: () => void;
  onFinish: () => void;
}) {
  if (!closing) {
    return (
      <List>
        <Row title="Seguir luego" sub="Se guarda lo que llevas" onClick={onPause} />
        <Row
          title="Terminar ya"
          sub={`Queda en ${done} de ${total} series`}
          onClick={onClosing}
        />
      </List>
    );
  }
  return (
    <>
      <p className="num pb-3 text-note text-mut">
        Queda en {done} de {total} series.
      </p>
      <NoteField
        value={note}
        onChange={onNote}
        placeholder="Por qué, si quieres: sin tiempo, molestia…"
        rows={2}
      />
      <div className="-mx-1.5 flex pt-4">
        <Cta disabled={pending} onClick={onFinish}>
          {pending ? "Guardando…" : "Terminar sesión"}
        </Cta>
      </div>
    </>
  );
}
