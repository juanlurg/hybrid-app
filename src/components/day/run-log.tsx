"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState, useTransition, type ReactNode } from "react";

import { StateMark } from "@/components/day/day-band";
import { GiantFigure } from "@/components/day/giant-figure";
import { LogRunForm, asField, type LoggedRun } from "@/components/day/log-run-form";
import { ActionBar, Cta, Problem, linkClass } from "@/components/ui/kit";
import { Sheet } from "@/components/ui/sheet";
import { Toast } from "@/components/ui/toast";
import { setSessionStatus } from "@/lib/actions/session";
import type { SessionStatus, SessionType } from "@/lib/domain/plan";
import { enqueueOp, flush } from "@/lib/offline/syncer";

export interface RunTarget {
  phaseId: string;
  slotId: string;
  scheduledOn: string;
  week: number;
  dayIndex: number;
  sessionType: SessionType;
  title: string;
}

/**
 * The part of a run day that changes under the finger: planned or done, and
 * with what. One tap marks it; the figures come later, or never.
 */
export function RunLog({
  target,
  prescription,
  planned,
  plannedMinutes,
  status,
  figures,
  notes,
  mark,
  instead,
  menu,
  head,
  note,
  children,
}: {
  target: RunTarget;
  prescription: string;
  /** The plan's figure, "55′" or "14 km". Null when it writes none. */
  planned: { value: string; unit?: string } | null;
  plannedMinutes: number;
  status: SessionStatus;
  /** What is logged of it. It outlives an undo, so marking it again
      brings its figures back. */
  figures: LoggedRun;
  /** The note that travelled with the log, kept as it came. */
  notes: string;
  /** Null when it cannot be marked: a week to come, or nothing planned.
      Quiet before its day, when running it now is the exception. */
  mark: { label: string; quiet: boolean } | null;
  /** What takes the place of the action, whatever is logged. */
  instead: ReactNode;
  menu: ReactNode;
  head: ReactNode;
  /** What to know before it. Gone once it is done. */
  note: ReactNode;
  children: ReactNode;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [editing, setEditing] = useState(false);
  const [undoTo, setUndoTo] = useState<SessionStatus | null>(null);
  const forgetUndo = useCallback(() => setUndoTo(null), []);
  const [error, setError] = useState<string | null>(null);

  // What this device just queued beats the server render until the server
  // has something new to say: offline, that render stays behind.
  const [local, setLocal] = useState<LoggedRun | null>(null);
  const stamp = JSON.stringify([status, figures]);
  const [seen, setSeen] = useState(stamp);
  if (seen !== stamp) {
    setSeen(stamp);
    setLocal(null);
  }

  const run = local ?? (status === "done" || status === "partial" ? figures : null);
  const partial = !local && status === "partial";

  function save(next: LoggedRun) {
    setError(null);
    setLocal(next);
    setEditing(false);
    start(async () => {
      // Write-ahead: registered on this device now, in the database
      // whenever there is network. Same key, same upsert, every time.
      await enqueueOp({
        kind: "run_log",
        key: target,
        prescription,
        ...next,
        notes,
        loggedAt: new Date().toISOString(),
      });
      // With no answer the server has nothing newer, and offline a refresh
      // would leave the page.
      if ((await flush())?.ok) router.refresh();
    });
  }

  function markDone() {
    setUndoTo(status);
    save(figures);
  }

  function undo(to: SessionStatus) {
    setError(null);
    setUndoTo(null);
    setEditing(false);
    start(async () => {
      try {
        // The log still in the queue would mark it done again.
        await flush();
        const res = await setSessionStatus({ ...target, status: to });
        if (res.ok) setLocal(null);
        else setError(res.error ?? "No se ha podido deshacer.");
      } catch {
        setError("Sin conexión. Deshazlo cuando vuelva la red.");
      }
    });
  }

  const facts = run
    ? [
        { label: "km", value: run.distanceKm },
        { label: "ppm", value: run.avgHr },
        { label: "esfuerzo", value: run.perceivedEffort },
        { label: "% de deriva", value: run.decouplingPct },
      ].filter((f) => f.value != null)
    : [];
  const figure =
    run?.durationMinutes != null
      ? { value: `${Math.round(run.durationMinutes)}′` }
      : planned;

  return (
    <>
      <div className="column flex-1 pb-4">
        {head}
        {run ? null : note}

        <div className="@container mt-7 flex items-end justify-between gap-3">
          {figure ? (
            <GiantFigure
              {...figure}
              reservePx={(figure.unit ? 60 : 0) + (run ? 118 : 0)}
            />
          ) : null}
          {run ? (
            <span className="flex flex-none items-center gap-1.5 pb-2 text-lead">
              <StateMark state={partial ? "partial" : "done"} size={26} />
              {partial ? "En parte" : "Hecha"}
            </span>
          ) : null}
        </div>
        {facts.length > 0 ? (
          <p className="mt-4 flex flex-wrap gap-x-4.5 gap-y-1">
            {facts.map((f) => (
              <span key={f.label} className="flex flex-col">
                <span className="num text-lead">{asField(f.value)}</span>{" "}
                <span className="text-note font-semibold text-mut">{f.label}</span>
              </span>
            ))}
          </p>
        ) : null}

        {children}
        {error ? <Problem>{error}</Problem> : null}
      </div>

      <ActionBar>
        {menu}
        {instead ? (
          instead
        ) : run ? (
          <Cta
            onClick={() => {
              setUndoTo(null);
              setEditing(true);
            }}
          >
            {facts.length > 0 || run.durationMinutes != null
              ? "Corregir datos"
              : "Añadir datos"}
          </Cta>
        ) : mark ? (
          <Cta
            tone={mark.quiet ? "quiet" : "main"}
            className="flex-1"
            disabled={pending}
            onClick={markDone}
          >
            {mark.label}
          </Cta>
        ) : null}
      </ActionBar>

      <Toast
        message={run && undoTo ? "Marcada como hecha" : null}
        action="Deshacer"
        onAction={() => undoTo && undo(undoTo)}
        onDismiss={forgetUndo}
      />
      <Sheet
        open={editing}
        onClose={() => setEditing(false)}
        title="¿Cómo fue?"
      >
        <LogRunForm
          logged={run ?? figures}
          plannedMinutes={plannedMinutes}
          withDrift={target.sessionType === "run_long" || run?.decouplingPct != null}
          onSave={save}
        />
        <button
          type="button"
          onClick={() => undo("planned")}
          className={linkClass("mt-3")}
        >
          No la hice
        </button>
      </Sheet>
    </>
  );
}
