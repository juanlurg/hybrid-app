"use client";

import { useCallback, useState } from "react";
import { ChevronRight } from "lucide-react";

import { Chip, Cta, Figure, Problem, Row } from "@/components/ui/kit";
import { Sheet } from "@/components/ui/sheet";
import { Toast } from "@/components/ui/toast";
import { setLiftRm } from "@/lib/actions/profile";
import { recordMeasurement } from "@/lib/actions/program";
import {
  EPLEY_MAX_REPS,
  epley1RM,
  epleyLoad,
  formatWeight,
  round2,
  roundToStep,
} from "@/lib/engine";

import { NumberInput } from "./number-input";
import { attempt } from "./use-profile";

/** Serialisable projection of a `lifts` row — the RSC hands these down. */
export interface RmLift {
  id: string;
  name: string;
  e1rmKg: number;
  /** The weight a miss froze, or null. */
  heldAtKg: number | null;
  /** An open cut, with the RM the weights are really worked out from. */
  cut: { pct: number; rmKg: number } | null;
  /** The most recent logged set, with its day ("12 jul"). */
  lastSet: { weightKg: number; reps: number; rir: number | null; on: string } | null;
}

/** Past this the reps say more about stamina than about the RM. */
const RELIABLE_REPS = 10;

/**
 * The numbers every weight hangs from, each one behind its own sheet: an RM
 * moves every weight to come, so it is never one stray tap away.
 */
export function RmList({
  lifts,
  stepKg,
  barKg,
  today,
  syncs,
}: {
  lifts: RmLift[];
  stepKg: number;
  barKg: number;
  today: string;
  /** profiles.sync_rm_after_retest */
  syncs: boolean;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; undo?: () => void } | null>(
    null,
  );
  const dismiss = useCallback(() => setToast(null), []);
  const lift = lifts.find((l) => l.id === openId) ?? null;

  function saved(target: RmLift, rmKg: number, undoable: boolean) {
    setOpenId(null);
    setToast({
      message: `${target.name}: RM ${formatWeight(rmKg)} kg`,
      undo: undoable
        ? async () => {
            setToast(null);
            const problem = await attempt(() => setLiftRm(target.id, target.e1rmKg));
            setToast({
              message:
                problem ?? `${target.name} vuelve a ${formatWeight(target.e1rmKg)} kg`,
            });
          }
        : undefined,
    });
  }

  return (
    <>
      <div className="divide-y-2 divide-line">
        {lifts.map((l) => (
          <button
            key={l.id}
            type="button"
            onClick={() => setOpenId(l.id)}
            className="flex min-h-[68px] w-full items-center justify-between gap-3 py-2 text-left"
          >
            <span className="min-w-0">
              <span className="block text-lead">{l.name}</span>
              {l.heldAtKg != null ? (
                <span className="num mt-0.5 block text-note text-mut">
                  Congelado en {formatWeight(l.heldAtKg)} kg
                </span>
              ) : l.cut ? (
                <span className="num mt-0.5 block text-note text-mut">
                  Cuenta {formatWeight(l.cut.rmKg)} kg por fallos
                </span>
              ) : null}
            </span>
            <span className="flex flex-none items-center gap-2">
              <Figure value={formatWeight(l.e1rmKg)} unit="kg" />
              <ChevronRight
                aria-hidden
                size={20}
                strokeWidth={2.5}
                className="-mr-1 text-mut"
              />
            </span>
          </button>
        ))}
      </div>

      {lift ? (
        <RmSheet
          key={lift.id}
          lift={lift}
          stepKg={stepKg}
          barKg={barKg}
          today={today}
          syncs={syncs}
          onClose={() => setOpenId(null)}
          onSaved={(rmKg, undoable) => saved(lift, rmKg, undoable)}
          onFiled={() => {
            setOpenId(null);
            setToast({ message: "Re-test apuntado. La RM no cambia." });
          }}
        />
      ) : null}

      <Toast
        message={toast?.message ?? null}
        action={toast?.undo ? "Deshacer" : undefined}
        onAction={toast?.undo}
        onDismiss={dismiss}
      />
    </>
  );
}

function RmSheet({
  lift,
  stepKg,
  barKg,
  today,
  syncs,
  onClose,
  onSaved,
  onFiled,
}: {
  lift: RmLift;
  stepKg: number;
  barKg: number;
  today: string;
  syncs: boolean;
  onClose: () => void;
  onSaved: (rmKg: number, undoable: boolean) => void;
  onFiled: () => void;
}) {
  const [fromSet, setFromSet] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [rmKg, setRmKg] = useState(lift.e1rmKg);
  // With no history the set opens on what the app already believes: five
  // reps at the load that reads back as today's RM.
  const [weightKg, setWeightKg] = useState(
    lift.lastSet?.weightKg ?? roundToStep(epleyLoad(lift.e1rmKg, 5), stepKg),
  );
  const [reps, setReps] = useState(lift.lastSet?.reps ?? 5);
  const [rir, setRir] = useState(Math.min(3, lift.lastSet?.rir ?? 0));

  // A new RM lands on the step; the one it had stays as it was typed.
  const settleRm = (kg: number) => Math.max(barKg, roundToStep(kg, stepKg));
  const settleWeight = (kg: number) => Math.max(stepKg, roundToStep(kg, stepKg));
  const settleReps = (n: number) =>
    Math.min(EPLEY_MAX_REPS - rir, Math.max(1, Math.round(n)));

  // Reps left in the tank count as reps done.
  const estimateKg = roundToStep(
    epley1RM(settleWeight(weightKg), settleReps(reps) + rir),
    stepKg,
  );
  const deltaKg = round2(estimateKg - lift.e1rmKg);
  const nextKg = rmKg === lift.e1rmKg ? rmKg : settleRm(rmKg);
  // A re-test at the same RM still says something while a miss is open.
  const missed = lift.heldAtKg != null || lift.cut != null;

  async function save(action: Parameters<typeof attempt>[0], done: () => void) {
    setError(null);
    setPending(true);
    const problem = await attempt(action);
    setPending(false);
    if (problem) setError(problem);
    else done();
  }

  const adjust = () =>
    save(
      () => setLiftRm(lift.id, nextKg),
      () => onSaved(nextKg, true),
    );

  const retest = () =>
    save(
      () =>
        recordMeasurement({
          kind: "rm_estimate",
          takenOn: today,
          label: lift.name,
          value: estimateKg,
          unit: "kg",
          liftId: lift.id,
        }),
      // A re-test also lifts a freeze or a cut, which setting the RM back
      // would not restore: there is no honest undo for those.
      () =>
        syncs
          ? onSaved(estimateKg, !missed)
          : onFiled(),
    );

  if (fromSet) {
    return (
      <Sheet
        open
        onClose={onClose}
        title="Hice una serie de…"
        footer={
          <>
            <Cta tone="quiet" onClick={() => setFromSet(false)}>
              Volver
            </Cta>
            <Cta disabled={pending || (syncs && deltaKg === 0 && !missed)} onClick={retest}>
              {syncs ? `Usar ${formatWeight(estimateKg)} kg` : "Apuntar re-test"}
            </Cta>
          </>
        }
      >
        <p className="num text-note text-mut">
          {lift.name}
          {lift.lastSet ? `. La última que apuntaste, el ${lift.lastSet.on}.` : null}
        </p>
        <div className="mt-3 space-y-2">
          <NumberInput
            label="el peso"
            unit="kg"
            value={weightKg}
            onChange={setWeightKg}
            step={stepKg}
            settle={settleWeight}
          />
          <NumberInput
            label="las repeticiones"
            unit="reps"
            value={reps}
            onChange={setReps}
            step={1}
            settle={settleReps}
          />
        </div>
        <p className="mt-4 text-name">Me quedaban</p>
        <div className="mt-2 grid grid-cols-4 gap-2">
          {[0, 1, 2, 3].map((n) => (
            <Chip
              key={n}
              active={rir === n}
              aria-label={`${n} en reserva`}
              onClick={() => {
                setRir(n);
                setReps((r) => Math.min(r, EPLEY_MAX_REPS - n));
              }}
              className="num text-name"
            >
              {n}
            </Chip>
          ))}
        </div>

        <div className="mt-5 flex items-center justify-between gap-3 border-t-2 border-line pt-4">
          <span>
            <span className="block text-lead">Tu RM</span>
            <span className="num mt-0.5 block text-note text-mut">
              {deltaKg === 0
                ? "La que ya tienes"
                : `${formatWeight(Math.abs(deltaKg))} kg ${deltaKg > 0 ? "más" : "menos"} que ahora`}
            </span>
          </span>
          <Figure value={formatWeight(estimateKg)} unit="kg" />
        </div>
        {reps + rir > RELIABLE_REPS ? (
          <p className="mt-3 text-note text-mut">
            Con más de {RELIABLE_REPS} reps sale inflada. Mejor una serie de 3 a 6.
          </p>
        ) : null}
        {syncs && missed ? (
          <p className="mt-3 text-note text-mut">
            {lift.heldAtKg != null
              ? "Usarla también descongela el peso."
              : "Usarla también quita la bajada por fallos."}
          </p>
        ) : null}
        {syncs ? null : (
          <p className="mt-3 text-note text-mut">
            Tienes apagado que el re-test cambie la RM: solo se apunta.
          </p>
        )}
        {error ? <Problem>{error}</Problem> : null}
      </Sheet>
    );
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={lift.name}
      footer={
        <Cta disabled={pending || nextKg === lift.e1rmKg} onClick={adjust}>
          Guardar
        </Cta>
      }
    >
      <p className="num text-note text-mut">
        {lift.heldAtKg != null
          ? `El peso está congelado en ${formatWeight(lift.heldAtKg)} kg por un fallo. Cambiar la RM no lo sube: se suelta al completar todas las series con ese peso.`
          : lift.cut
            ? `Bajada un ${lift.cut.pct} % por fallos: los pesos salen de ${formatWeight(lift.cut.rmKg)} kg.`
            : "Cambia tus pesos desde hoy, no lo ya hecho."}
      </p>
      <div className="mt-4">
        <NumberInput
          label="la RM"
          unit="kg"
          value={rmKg}
          onChange={setRmKg}
          step={stepKg}
          settle={settleRm}
        />
      </div>
      {error ? <Problem>{error}</Problem> : null}
      <div className="mt-4 border-t-2 border-line">
        <Row
          title="Hice una serie de…"
          sub="Peso y reps, y sale tu RM"
          onClick={() => {
            setError(null);
            setFromSet(true);
          }}
        />
      </div>
    </Sheet>
  );
}
