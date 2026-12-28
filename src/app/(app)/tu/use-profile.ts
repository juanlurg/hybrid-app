"use client";

import { useCallback, useState } from "react";

import { updateProfile } from "@/lib/actions/profile";
import type { Database } from "@/lib/supabase/database.types";

type ProfilePatch = Database["public"]["Tables"]["profiles"]["Update"];

/** Run a server action; the problem to show, or null when it went through. */
export async function attempt(
  action: () => Promise<{ ok: boolean; error?: string }>,
): Promise<string | null> {
  try {
    const res = await action();
    return res.ok ? null : (res.error ?? "No se ha podido guardar.");
  } catch {
    return "Sin conexión. Inténtalo cuando vuelva la red.";
  }
}

/**
 * The columns one screen owns. A change shows at once and goes back to what
 * it was when the server says no — only its own columns, so a later change
 * that did land stays.
 */
export function useProfile<T extends ProfilePatch>(initial: T) {
  const [profile, setProfile] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const clearError = useCallback(() => setError(null), []);

  /** For a sheet, which shows the problem where the value was typed. */
  async function save(patch: Partial<T>): Promise<string | null> {
    const before = Object.fromEntries(
      Object.keys(patch).map((key) => [key, profile[key as keyof T]]),
    ) as Partial<T>;
    setProfile((p) => ({ ...p, ...patch }));
    const problem = await attempt(() => updateProfile(patch as ProfilePatch));
    if (problem) setProfile((p) => ({ ...p, ...before }));
    return problem;
  }

  /** For a control on the page. */
  async function change(patch: Partial<T>) {
    setError(null);
    setError(await save(patch));
  }

  return { profile, save, change, error, clearError };
}
