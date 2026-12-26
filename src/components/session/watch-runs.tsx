"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import type { QueueOp } from "@/lib/offline/queue";
import { enqueueOp, flush } from "@/lib/offline/syncer";

/**
 * Brings in the runs the watch recorded, when the app opens or comes back
 * to the front. What this device has queued lands first, so a run logged
 * by hand is never overwritten. Renders nothing.
 */
export function WatchRuns() {
  const router = useRouter();

  useEffect(() => {
    let busy = false;
    const read = async () => {
      if (busy || document.visibilityState !== "visible") return;
      busy = true;
      try {
        await flush();
        // Twice when a run lands: its detail hangs from the row just written.
        for (let pass = 0; pass < 2; pass++) {
          const res = await fetch("/api/watch/runs");
          if (!res.ok) return;
          const { runs } = (await res.json()) as { runs: QueueOp[] };
          if (runs.length === 0) return;
          for (const op of runs) await enqueueOp(op);
          await flush();
          router.refresh();
          if (!runs.some((op) => op.kind === "run_log")) return;
        }
      } catch {
        // Offline: the next time the app opens.
      } finally {
        busy = false;
      }
    };
    void read();
    document.addEventListener("visibilitychange", read);
    return () => document.removeEventListener("visibilitychange", read);
  }, [router]);

  return null;
}
