"use client";

import { useEffect, useState } from "react";

import { ActionBar, CtaLink, Screen, Title } from "@/components/ui/kit";
import { cn } from "@/lib/cn";
import type { ResolvedExercise } from "@/lib/domain/plan";
import { summarise } from "@/lib/domain/summary";
import type { LocalSessionState } from "@/lib/offline/local-session";
import { onFlushResult, pendingOps } from "@/lib/offline/syncer";

/**
 * A session closed with no signal: what was done, and that it is safe here.
 * What it changes next time waits for the server, so nothing is said of it.
 */
export function LocalSummary({
  local,
  exercises,
}: {
  local: LocalSessionState;
  exercises: ResolvedExercise[];
}) {
  const [pending, setPending] = useState<number | null>(null);
  useEffect(() => {
    const read = () => void pendingOps().then(setPending);
    read();
    return onFlushResult(read);
  }, []);

  const rows = exercises.map((ex) =>
    summarise(
      ex.id,
      ex.name,
      ex.isPrimary,
      ex.sets,
      ex.loadMode,
      Object.entries(local.logs)
        .filter(([k]) => Number(k.split(":")[0]) === ex.position)
        .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
        .map(([, e]) => ({
          reps: e.timed ? null : e.value,
          seconds: e.timed ? e.value : null,
          weight_kg: e.weightKg,
          missed_range: e.missed,
        })),
    ),
  );
  const planned = exercises.reduce((n, e) => n + e.sets, 0);
  const done = rows.reduce((n, r) => n + r.doneSets, 0);

  return (
    <Screen
      kind="strength"
      className="min-h-dvh pt-[env(safe-area-inset-top)] [--nav:var(--safe-bottom)]"
    >
      <div className="column flex-1 pb-4">
        <Title
          under={
            pending === 0
              ? "Ya está subida."
              : "Está guardada en este móvil y se sube sola cuando vuelva la red."
          }
        >
          {local.status === "done" ? "Hecha" : "Hecha en parte"}
        </Title>
        <p className="num mt-6 text-lead">
          {done} de {planned} series
        </p>
        <div className="mt-2">
          {rows.map((r) => (
            <div
              key={r.key}
              className={cn(
                "grid min-h-12 grid-cols-[1fr_auto] items-center gap-3 py-1",
                r.doneSets === 0 && "text-mut",
              )}
            >
              <span className="text-[18px] leading-tight font-semibold">{r.name}</span>
              <span className="num text-right text-note font-bold">
                {r.doneSets === 0 ? "sin hacer" : `${r.weightLabel} · ${r.repsLabel.replaceAll(" · ", " ")}`}
              </span>
            </div>
          ))}
        </div>
      </div>
      <ActionBar>
        <CtaLink href="/">Volver a Hoy</CtaLink>
      </ActionBar>
    </Screen>
  );
}
