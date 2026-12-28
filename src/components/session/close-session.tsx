"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { ActionBar, Cta, Problem, Screen, TopBar } from "@/components/ui/kit";
import { createLocalSession, finishLocalSession } from "@/lib/offline/local-session";
import type { SessionKey } from "@/lib/offline/queue";
import {
  enqueueOp,
  flush,
  getLocalSession,
  putLocalSession,
} from "@/lib/offline/syncer";

/**
 * A session left open whose exercises are no longer in the active plan:
 * there is nothing to go on with, so it closes with the sets it has.
 */
export function CloseSession({
  sessionId,
  sessionKey,
  title,
  sets,
  lastSetAt,
}: {
  sessionId: string;
  /** Null when its phase or its slot no longer exists. */
  sessionKey: SessionKey | null;
  title: string;
  sets: number;
  /** When it really ended. Null with no sets. */
  lastSetAt: string | null;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [waiting, setWaiting] = useState(false);
  return (
    <Screen className="min-h-dvh [--nav:var(--safe-bottom)]">
      <TopBar title={title || "Sesión"} href="/" />
      <div className="column flex-1 pt-6">
        <h2 className="text-head">Ya no está en tu plan</h2>
        <p className="num mt-3 text-note text-mut">
          Se quedó sin terminar, con {sets} {sets === 1 ? "serie" : "series"}. No se
          puede seguir, pero sí cerrar.
        </p>
        {waiting ? (
          <Problem>Sin conexión. Se cierra al volver la red.</Problem>
        ) : null}
      </div>
      <ActionBar>
        <Cta
          disabled={pending || waiting}
          onClick={() =>
            start(async () => {
              const finishedAt = lastSetAt ?? new Date().toISOString();
              // The queue reads the session's key off the local copy.
              if (sessionKey) {
                const local =
                  (await getLocalSession(sessionId)) ??
                  createLocalSession(sessionId, sessionKey, finishedAt);
                await putLocalSession(finishLocalSession(local, finishedAt, 0));
              }
              await enqueueOp({
                kind: "session_finish",
                localSessionId: sessionId,
                finishedAt,
                notes: null,
              });
              if ((await flush())?.ok) router.replace(`/sesion/${sessionId}/resumen`);
              else setWaiting(true);
            })
          }
        >
          {pending ? "Cerrando…" : "Cerrar con lo que hay"}
        </Cta>
      </ActionBar>
    </Screen>
  );
}
