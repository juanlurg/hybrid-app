"use client";

import { useEffect, useSyncExternalStore } from "react";

import { Segmented } from "@/components/ui/kit";
import {
  STRENGTH_KEY,
  THEME_COLOR,
  THEME_KEY,
  type StrengthColor,
  type ThemePref,
} from "@/lib/theme";

const OPTIONS: Array<{ value: ThemePref; label: string }> = [
  { value: "light", label: "Claro" },
  { value: "dark", label: "Oscuro" },
  { value: "system", label: "Sistema" },
];

const STRENGTH_OPTIONS: Array<{ value: StrengthColor; label: string }> = [
  { value: "amarillo", label: "Amarillo" },
  { value: "lila", label: "Lila" },
];

/* Both preferences live in localStorage, so it is an external store: the
   controls read it rather than mirroring it into React state. */
const listeners = new Set<() => void>();

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}

function readPref(): ThemePref {
  const stored = localStorage.getItem(THEME_KEY);
  return stored === "light" || stored === "dark" ? stored : "system";
}

function apply(pref: ThemePref) {
  const dark =
    pref === "dark" ||
    (pref === "system" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";

  /* The two `theme-color` metas are keyed on the OS preference, which an
     override contradicts: pin both to the resolved colour so the browser
     chrome cannot end up dark above a light app. */
  for (const meta of document.querySelectorAll("meta[name=theme-color]")) {
    const own = meta.getAttribute("media")?.includes("dark")
      ? THEME_COLOR.dark
      : THEME_COLOR.light;
    meta.setAttribute(
      "content",
      pref === "system" ? own : dark ? THEME_COLOR.dark : THEME_COLOR.light,
    );
  }
}

/** The theme itself was already stamped before first paint. */
export function ThemeToggle() {
  const pref = useSyncExternalStore<ThemePref>(subscribe, readPref, () => "system");

  // "Sistema" keeps meaning the system after the first paint too.
  useEffect(() => {
    if (pref !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const sync = () => apply("system");
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, [pref]);

  function choose(next: ThemePref) {
    if (next === "system") localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, next);
    apply(next);
    for (const notify of listeners) notify();
  }

  return <Segmented value={pref} options={OPTIONS} onChange={choose} />;
}

function readStrength(): StrengthColor {
  return localStorage.getItem(STRENGTH_KEY) === "lila" ? "lila" : "amarillo";
}

/** Stamped before first paint too, by the same script. */
export function StrengthColorToggle() {
  const color = useSyncExternalStore<StrengthColor>(
    subscribe,
    readStrength,
    () => "amarillo",
  );

  function choose(next: StrengthColor) {
    if (next === "lila") {
      localStorage.setItem(STRENGTH_KEY, next);
      document.documentElement.dataset.strength = next;
    } else {
      localStorage.removeItem(STRENGTH_KEY);
      delete document.documentElement.dataset.strength;
    }
    for (const notify of listeners) notify();
  }

  return (
    <Segmented value={color} options={STRENGTH_OPTIONS} onChange={choose} />
  );
}
