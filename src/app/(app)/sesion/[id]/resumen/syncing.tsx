"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { Note } from "@/components/ui/kit";
import { onFlushResult, pendingOps } from "@/lib/offline/syncer";

/**
 * This page is what the server knows. While the device still holds sets to
 * upload it says so, and it reads itself again once they land.
 */
export function Syncing() {
  const router = useRouter();
  const [pending, setPending] = useState(0);

  useEffect(() => {
    // No IndexedDB (private mode): nothing can be waiting in it.
    void pendingOps().then(setPending, () => {});
    return onFlushResult(() => {
      void pendingOps().then(setPending);
      router.refresh();
    });
  }, [router]);

  if (pending === 0) return null;
  return (
    <Note title="Quedan datos por subir" className="mt-5">
      Están en este móvil y se suben solas al volver la red.
    </Note>
  );
}
