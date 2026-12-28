"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import { useState } from "react";

import { Cta, List, Problem, Row, Stepper, linkClass } from "@/components/ui/kit";
import { Sheet } from "@/components/ui/sheet";
import { restLabel, type ProgramExerciseRow } from "@/lib/domain/plan";
import {
  formatWeight,
  loadableWeight,
  nextLoadableWeight,
  type EngineConfig,
} from "@/lib/engine";
import {
  deleteExercise,
  moveExercise,
  swapExercise,
  updateExercise,
} from "@/lib/actions/program";

import { CatalogList, type CatalogEntry } from "./catalog-list";
import { weightOf, type PlanExercise } from "./session-editor";
import { useSave } from "./use-save";

const ARROW =
  "flex h-11 w-11 flex-none items-center justify-center rounded-md bg-well text-on disabled:opacity-40";

/**
 * One exercise of the plan. Another in its place is the main thing; its
 * numbers are a draft until "Guardar", so ten taps are one write.
 */
export function ExerciseSheet({
  exercise,
  place,
  runsInto,
  total,
  catalog,
  pattern,
  config,
  onClose,
  onDone,
}: {
  exercise: PlanExercise;
  /** 1-based, in the order of the session. */
  place: number;
  /** The next of its superset: between the two there is no rest to set. */
  runsInto: string | null;
  total: number;
  catalog: CatalogEntry[];
  pattern: string | null;
  config: EngineConfig;
  onClose: () => void;
  /** Saved, with the row as it was for the undo. */
  onDone: (text: string, before: ProgramExerciseRow) => void;
}) {
  const { row, repsByWeek } = exercise;
  const { save, pending, error } = useSave();
  const [swapping, setSwapping] = useState(false);
  const saved = {
    sets: row.sets,
    repMin: row.rep_min,
    repMax: row.rep_max,
    restSeconds: row.rest_seconds,
    fixedWeightKg:
      row.load_mode === "engine" || row.fixed_weight_kg == null
        ? null
        : loadableWeight(Number(row.fixed_weight_kg), row.equipment, config),
  };
  const [draft, setDraft] = useState(saved);
  const dirty = (Object.keys(saved) as Array<keyof typeof saved>).some(
    (k) => draft[k] !== saved[k],
  );
  const set = (patch: Partial<typeof draft>) => setDraft({ ...draft, ...patch });

  const timed = row.effort === "seconds";
  const step = timed ? 5 : 1;
  const unit = timed ? "″" : "";
  const what = timed ? "segundos" : "reps";

  const move = (direction: -1 | 1) => save(() => moveExercise(row.id, direction));

  if (swapping) {
    return (
      <Sheet open onClose={onClose} title={`En vez de ${row.name}`}>
        {error ? <Problem>{error}</Problem> : null}
        <CatalogList
          catalog={catalog}
          pattern={pattern}
          disabled={pending}
          onPick={(c) =>
            save(
              () => swapExercise(row.id, c.id),
              () => onDone(`${c.name} por ${row.name}`, row),
            )
          }
        />
      </Sheet>
    );
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={row.name}
      footer={
        dirty ? (
          <Cta
            disabled={pending}
            onClick={() =>
              save(
                () => updateExercise(row.id, draft),
                () => onDone(`${row.name} guardado`, row),
              )
            }
          >
            Guardar
          </Cta>
        ) : undefined
      }
    >
      {row.is_primary ? (
        <p className="text-note text-mut">
          Es un básico: su peso sale de tu RM, y no se cambia ni se quita.
        </p>
      ) : (
        <Cta
          tone="quiet"
          className="mt-1 w-full"
          onClick={() => setSwapping(true)}
        >
          Cambiar por otro
        </Cta>
      )}
      {error ? <Problem>{error}</Problem> : null}

      <List className="mt-3">
        <Row
          title="Series"
          value={
            <Stepper
              label="las series"
              value={draft.sets}
              onDecrement={() => set({ sets: Math.max(1, draft.sets - 1) })}
              onIncrement={() => set({ sets: Math.min(12, draft.sets + 1) })}
            />
          }
        />
        {repsByWeek ? (
          <Row title="Reps" sub="Las reps cambian cada semana." />
        ) : (
          <>
            <Row
              title={timed ? "Segundos, de" : "Reps, de"}
              value={
                <Stepper
                  label={`el mínimo de ${what}`}
                  value={`${draft.repMin}${unit}`}
                  onDecrement={() =>
                    set({ repMin: Math.max(step, draft.repMin - step) })
                  }
                  onIncrement={() =>
                    set({
                      repMin: draft.repMin + step,
                      repMax: Math.max(draft.repMax, draft.repMin + step),
                    })
                  }
                />
              }
            />
            <Row
              title={timed ? "Segundos, a" : "Reps, a"}
              value={
                <Stepper
                  label={`el máximo de ${what}`}
                  value={`${draft.repMax}${unit}`}
                  onDecrement={() => {
                    const repMax = Math.max(step, draft.repMax - step);
                    set({ repMax, repMin: Math.min(draft.repMin, repMax) });
                  }}
                  onIncrement={() => set({ repMax: draft.repMax + step })}
                />
              }
            />
          </>
        )}
        {runsInto ? (
          <Row title="Descanso" sub={`Ninguno: va seguido con ${runsInto}.`} />
        ) : (
          <Row
            title="Descanso"
            value={
              <Stepper
                label="el descanso"
                value={restLabel(draft.restSeconds)}
                onDecrement={() =>
                  set({ restSeconds: Math.max(0, draft.restSeconds - 15) })
                }
                onIncrement={() => set({ restSeconds: draft.restSeconds + 15 })}
              />
            }
          />
        )}
        {draft.fixedWeightKg != null ? (
          <Row
            title="Peso"
            value={
              <Stepper
                label="el peso"
                value={`${formatWeight(draft.fixedWeightKg)} kg`}
                onDecrement={() =>
                  set({
                    fixedWeightKg: nextLoadableWeight(
                      draft.fixedWeightKg!,
                      -1,
                      row.equipment,
                      config,
                    ),
                  })
                }
                onIncrement={() =>
                  set({
                    fixedWeightKg: nextLoadableWeight(
                      draft.fixedWeightKg!,
                      1,
                      row.equipment,
                      config,
                    ),
                  })
                }
              />
            }
          />
        ) : row.is_primary ? null : (
          <Row title="Peso" value={weightOf(exercise)} />
        )}
        <Row
          title="Orden"
          value={
            <span className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Subir un puesto"
                disabled={pending || place === 1}
                onClick={() => move(-1)}
                className={ARROW}
              >
                <ArrowUp aria-hidden size={18} strokeWidth={2.75} />
              </button>
              <span className="min-w-16 text-center text-name text-on">
                {place} de {total}
              </span>
              <button
                type="button"
                aria-label="Bajar un puesto"
                disabled={pending || place === total}
                onClick={() => move(1)}
                className={ARROW}
              >
                <ArrowDown aria-hidden size={18} strokeWidth={2.75} />
              </button>
            </span>
          }
        />
      </List>
      {row.is_primary ? null : (
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            save(
              () => deleteExercise(row.id),
              () => onDone(`${row.name} fuera`, row),
            )
          }
          className={linkClass("mt-3 text-alert")}
        >
          Quitar de la sesión
        </button>
      )}
    </Sheet>
  );
}
