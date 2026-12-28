"use client";

import { useState, useTransition } from "react";

/**
 * One write at a time, and in plain words what went wrong with it: `error`
 * for a sheet to show in place, `onError` for a page that may be scrolled.
 */
export function useSave(onError?: (message: string) => void) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function fail(message: string) {
    setError(message);
    onError?.(message);
  }

  function save<R extends { ok: boolean; error?: string }>(
    write: () => Promise<R>,
    done?: (res: R) => void,
  ) {
    setError(null);
    start(async () => {
      try {
        const res = await write();
        if (res.ok) done?.(res);
        else fail(res.error ?? "No se ha podido guardar.");
      } catch {
        fail("Sin conexión: no se ha guardado. Inténtalo cuando vuelva la red.");
      }
    });
  }

  return { save, pending, error };
}
