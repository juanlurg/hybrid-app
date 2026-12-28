"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { linkClass, Problem } from "@/components/ui/kit";
import { enqueueOp, flush } from "@/lib/offline/syncer";

/** Takes back what a missed set did to its lift, by the runner's own op. */
export function UndoMiss({
  sessionId,
  position,
  setIndex,
  label,
}: {
  sessionId: string;
  position: number;
  setIndex: number;
  label: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [waiting, setWaiting] = useState(false);

  if (waiting) {
    return <Problem>Sin conexión. Se deshace al volver la red.</Problem>;
  }
  return (
    <button
      type="button"
      aria-label={label}
      disabled={pending}
      className={linkClass()}
      onClick={() =>
        start(async () => {
          await enqueueOp({
            kind: "engine_undo",
            localSessionId: sessionId,
            position,
            setIndex,
          });
          const res = await flush();
          if (res?.ok) router.refresh();
          else setWaiting(true);
        })
      }
    >
      {pending ? "Deshaciendo…" : "Deshacer"}
    </button>
  );
}
