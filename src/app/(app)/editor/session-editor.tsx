"use client";

import { useCallback, useState } from "react";

import { ActionBar, Cta, List, Problem, Row, Screen, TopBar } from "@/components/ui/kit";
import { Sheet } from "@/components/ui/sheet";
import { Toast } from "@/components/ui/toast";
import { addExercise, deleteExercise, restoreExercise } from "@/lib/actions/program";
import { cn } from "@/lib/cn";
import {
  groupSupersets,
  repsLabel,
  restLabel,
  type ProgramExerciseRow,
} from "@/lib/domain/plan";
import type { EngineConfig } from "@/lib/engine";

import { CatalogList, type CatalogEntry } from "./catalog-list";
import { ExerciseSheet } from "./exercise-sheet";
import { useSave } from "./use-save";

export interface PlanExercise {
  row: ProgramExerciseRow;
  weightLabel: string;
  /** The cycle sets this basic's reps, so the row's own say nothing. */
  repsByWeek: boolean;
}

/** Inside a superset nothing rests but the last: the round is what closes. */
function schemeOf({ row, repsByWeek }: PlanExercise, rests: boolean): string {
  const unit = row.effort === "seconds" ? "″" : "";
  const work = repsByWeek
    ? `${row.sets} ${row.sets === 1 ? "serie" : "series"}`
    : `${row.sets} × ${repsLabel(row.rep_min, row.rep_max)}${unit}`;
  return rests ? `${work} · descanso ${restLabel(row.rest_seconds)}` : work;
}

/** An engine load is another number each week, so here it is where it comes from. */
export const weightOf = ({ row, weightLabel }: PlanExercise) =>
  row.load_mode === "engine" ? "según tu RM" : weightLabel;

/** The exercises of one session of the plan, each a row that opens itself. */
export function SessionEditor({
  slotId,
  title,
  scope,
  backHref,
  exercises,
  catalog,
  patternOf,
  config,
}: {
  slotId: string;
  title: string;
  scope: string;
  backHref: string;
  exercises: PlanExercise[];
  /** Already filtered by the athlete's equipment. */
  catalog: CatalogEntry[];
  /** Catalogue id → movement pattern, for exercises the gym no longer has too. */
  patternOf: Record<string, string | null>;
  config: EngineConfig;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [toast, setToast] = useState<{ text: string; undo?: () => void } | null>(null);
  const { save, pending, error } = useSave((text) => setToast({ text }));
  const dismiss = useCallback(() => setToast(null), []);
  const index = exercises.findIndex((e) => e.row.id === openId);
  const open = exercises[index];
  const groups = groupSupersets(exercises, (e) => e.row.superset_group);
  const offered = catalog.filter(
    (c) => !exercises.some((e) => e.row.exercise_id === c.id),
  );
  const openGroup = groups.find((g) => g.includes(open)) ?? [];

  return (
    <Screen>
      <TopBar title={title} href={backHref} />
      <div className="column flex-1 pt-4 pb-4">
        <p className="num text-note font-semibold text-mut">{scope}</p>
        <List className="mt-2">
          {groups.map((group) => (
            <div
              key={group[0].row.id}
              className={cn(
                group.length > 1 &&
                  "relative before:absolute before:inset-y-3 before:-left-3 before:w-[5px] before:rounded-full before:bg-fig",
              )}
            >
              {group.length > 1 ? (
                <span className="sr-only">Sin descanso entre estos ejercicios:</span>
              ) : null}
              {group.map((e) => (
                <Row
                  key={e.row.id}
                  title={e.row.name}
                  sub={<span className="num">{schemeOf(e, e === group.at(-1))}</span>}
                  value={weightOf(e)}
                  onClick={() => setOpenId(e.row.id)}
                />
              ))}
            </div>
          ))}
        </List>
      </div>

      <ActionBar>
        <Cta onClick={() => setAdding(true)}>Añadir ejercicio</Cta>
      </ActionBar>

      {open ? (
        <ExerciseSheet
          key={open.row.id}
          exercise={open}
          place={index + 1}
          runsInto={openGroup[openGroup.indexOf(open) + 1]?.row.name ?? null}
          total={exercises.length}
          catalog={offered}
          pattern={patternOf[open.row.exercise_id ?? ""] ?? null}
          config={config}
          onClose={() => setOpenId(null)}
          onDone={(text, before) => {
            setOpenId(null);
            setToast({
              text,
              undo: () => {
                setToast(null);
                save(() => restoreExercise(before));
              },
            });
          }}
        />
      ) : null}

      <Sheet open={adding} onClose={() => setAdding(false)} title="Añadir ejercicio">
        {error ? <Problem>{error}</Problem> : null}
        <CatalogList
          catalog={offered}
          disabled={pending}
          onPick={(c) =>
            save(
              () => addExercise(slotId, c.id),
              ({ id }) => {
                setAdding(false);
                setToast({
                  text: `${c.name} al final de la sesión`,
                  undo: () => {
                    setToast(null);
                    save(() => deleteExercise(id!));
                  },
                });
              },
            )
          }
        />
      </Sheet>

      <Toast
        message={toast?.text ?? null}
        action={toast?.undo ? "Deshacer" : undefined}
        onAction={toast?.undo}
        onDismiss={dismiss}
      />
    </Screen>
  );
}
