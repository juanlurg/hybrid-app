"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";

import { EffortScale, asField, readNumber } from "@/components/day/log-run-form";
import { ActionBar, Chip, Cta, Field, Problem } from "@/components/ui/kit";
import { Sheet } from "@/components/ui/sheet";
import type { ExtraType, QueueOp } from "@/lib/offline/queue";
import { enqueueOp, flush } from "@/lib/offline/syncer";

export interface LoggedExtra {
  id: string;
  sessionType: ExtraType;
  title: string;
  durationMinutes: number | null;
  distanceKm: number | null;
  avgHr: number | null;
  perceivedEffort: number | null;
  notes: string;
}

/** What it was. Only a run files as running; the rest is aerobic work. */
const KINDS: Array<{ title: string; type: ExtraType }> = [
  { title: "Rodillo", type: "cross" },
  { title: "Bici", type: "cross" },
  { title: "Carrera", type: "run_easy" },
  { title: "Caminata", type: "cross" },
  { title: "Natación", type: "cross" },
  { title: "Otra", type: "cross" },
];

export function ExtraForm({
  date,
  dateLabel,
  editing,
  back,
  children,
}: {
  date: string;
  dateLabel: string;
  editing: LoggedExtra | null;
  /** The day it belongs to. */
  back: string;
  /** What was already logged that day. */
  children: ReactNode;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  const [title, setTitle] = useState(editing?.title ?? KINDS[0].title);
  const [minutes, setMinutes] = useState(asField(editing?.durationMinutes ?? null));
  const [distance, setDistance] = useState(asField(editing?.distanceKm ?? null));
  const [avgHr, setAvgHr] = useState(asField(editing?.avgHr ?? null));
  const [effort, setEffort] = useState(editing?.perceivedEffort ?? null);
  const [notes, setNotes] = useState(editing?.notes ?? "");

  /** Same write-ahead queue as everything else: on this device now, in the
      database whenever there is network. */
  function write(op: QueueOp) {
    start(async () => {
      await enqueueOp(op);
      // The day it goes back to is read from the server.
      await flush();
      router.replace(back);
    });
  }

  function submit() {
    const durationMinutes = readNumber(minutes, "minutes");
    if (!durationMinutes) {
      setError("Escribe los minutos, que es lo que cuenta.");
      return;
    }
    const distanceKm = readNumber(distance, "km");
    const bpm = readNumber(avgHr, "bpm");
    if (distanceKm === undefined || bpm === undefined) {
      setError(
        `Revisa ${distanceKm === undefined ? "la distancia" : "el pulso"}: escribe un número o déjalo en blanco.`,
      );
      return;
    }
    setError(null);
    write({
      kind: "extra_log",
      id: editing?.id ?? crypto.randomUUID(),
      scheduledOn: date,
      sessionType:
        KINDS.find((k) => k.title === title)?.type ?? editing?.sessionType ?? "cross",
      title,
      durationMinutes,
      distanceKm,
      avgHr: bpm,
      perceivedEffort: effort,
      notes: notes.trim(),
      loggedAt: new Date().toISOString(),
    });
  }

  return (
    <>
      <div className="column flex-1 pb-6">
        <p className="pt-5 text-note font-semibold text-mut">{dateLabel}</p>
        {children}

        <div role="group" aria-label="Qué hiciste" className="mt-4 flex flex-wrap gap-2">
          {KINDS.map((k) => (
            <Chip
              key={k.title}
              active={title === k.title}
              onClick={() => setTitle(k.title)}
            >
              {k.title}
            </Chip>
          ))}
        </div>

        <label className="mt-6 flex items-baseline gap-3 border-b-[3px] border-on pb-1">
          <input
            aria-label="Minutos"
            inputMode="numeric"
            maxLength={4}
            value={minutes}
            placeholder="0"
            onChange={(e) => setMinutes(e.target.value)}
            // As wide as what is typed, so the unit stays beside it.
            style={{ width: `${0.62 * Math.max(1, minutes.length)}em` }}
            className="num min-w-0 bg-transparent text-[112px] leading-none font-extrabold tracking-[-0.055em] text-fig"
          />
          <span className="flex-none text-lead">minutos</span>
        </label>

        <div className="mt-7 flex flex-col gap-5">
          <EffortScale value={effort} onChange={setEffort} />
          <div className="grid grid-cols-2 gap-3">
            <Field
              label="Distancia"
              unit="km"
              inputMode="decimal"
              value={distance}
              onChange={(e) => setDistance(e.target.value)}
            />
            <Field
              label="Pulso medio"
              unit="ppm"
              inputMode="numeric"
              value={avgHr}
              onChange={(e) => setAvgHr(e.target.value)}
            />
          </div>
          <label className="block">
            <span className="block text-note font-semibold text-mut">Nota</span>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              maxLength={2000}
              className="mt-1.5 block w-full rounded-lg bg-well px-4 py-3 text-note text-on"
            />
          </label>
        </div>
      </div>

      <ActionBar className="flex-wrap">
        {error ? (
          <div className="w-full px-1.5">
            <Problem>{error}</Problem>
          </div>
        ) : null}
        {editing ? (
          <Cta tone="quiet" onClick={() => setConfirming(true)}>
            Borrar
          </Cta>
        ) : null}
        <Cta disabled={pending} onClick={submit}>
          Guardar
        </Cta>
      </ActionBar>

      {editing ? (
        <Sheet
          open={confirming}
          onClose={() => setConfirming(false)}
          title={`¿Borrar ${editing.title}?`}
          footer={
            <>
              <Cta tone="quiet" onClick={() => setConfirming(false)}>
                No
              </Cta>
              <Cta
                disabled={pending}
                className="text-field bg-alert"
                onClick={() => write({ kind: "extra_delete", id: editing.id })}
              >
                Borrar
              </Cta>
            </>
          }
        >
          <p className="text-note text-mut">
            Desaparece del {dateLabel.toLowerCase()} y de tu historial. No se
            puede deshacer.
          </p>
        </Sheet>
      ) : null}
    </>
  );
}
