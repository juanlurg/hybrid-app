"use client";

import { useRouter } from "next/navigation";
import { useTransition, type ReactNode } from "react";

import { Cta } from "@/components/ui/kit";
import type { SessionType } from "@/lib/domain/plan";
import { createLocalSession } from "@/lib/offline/local-session";
import { enqueueOp, flush, putLocalSession } from "@/lib/offline/syncer";

export interface DayTarget {
  phaseId: string;
  slotId: string;
  scheduledOn: string;
  week: number;
  dayIndex: number;
  sessionType: SessionType;
  title: string;
}

/** Opens a strength session on this device and goes into it. */
export function StartSessionButton({
  day,
  existingSessionId,
  children,
}: {
  day: DayTarget;
  existingSessionId: string | null;
  children: ReactNode;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();

  return (
    <Cta
      disabled={pending}
      onClick={() =>
        start(async () => {
          // Local-first: the session exists on this device before any
          // network happens; the flush lands it (and may hand back the
          // canonical id if another device already opened it). A day opened
          // and left before keeps its row.
          const localId = existingSessionId ?? crypto.randomUUID();
          const startedAt = new Date().toISOString();
          await putLocalSession(createLocalSession(localId, day, startedAt));
          await enqueueOp({
            kind: "session_start",
            localSessionId: localId,
            key: day,
            startedAt,
          });
          const res = await flush();
          const canonical =
            res?.results?.find((r) => r.localSessionId === localId)
              ?.canonicalSessionId ?? localId;
          router.push(`/sesion/${canonical}`);
        })
      }
    >
      {pending ? "Abriendo…" : children}
    </Cta>
  );
}
