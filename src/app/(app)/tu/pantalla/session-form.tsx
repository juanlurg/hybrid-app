"use client";

import { useSyncExternalStore } from "react";

import {
  isIOS,
  isStandalone,
  notificationsSupported,
  REST_NOTIFICATIONS_KEY,
} from "@/components/session/session-notification";
import { List, Row, Toggle } from "@/components/ui/kit";
import { Toast } from "@/components/ui/toast";

import { useProfile } from "../use-profile";

interface Preferences {
  auto_rest_timer: boolean;
  rest_sound: boolean;
  rest_vibration: boolean;
  keep_screen_awake: boolean;
  show_plate_breakdown: boolean;
}

export function SessionForm({ initial }: { initial: Preferences }) {
  const { profile, change, error, clearError } = useProfile(initial);

  const row = (key: keyof Preferences, title: string, sub?: string) => (
    <Row
      title={title}
      sub={sub}
      value={
        <Toggle
          label={title}
          checked={profile[key]}
          onChange={(next) => change({ [key]: next })}
        />
      }
    />
  );

  return (
    <>
      <List className="mt-1">
        {row("auto_rest_timer", "Descanso automático", "Empieza al apuntar cada serie")}
        {row("rest_sound", "Sonido al acabar el descanso")}
        {row("rest_vibration", "Vibración al acabar el descanso")}
        <NotificationsRow />
        {row("keep_screen_awake", "Pantalla siempre encendida")}
        {row("show_plate_breakdown", "Dibujar los discos")}
      </List>
      <Toast message={error} onDismiss={clearError} />
    </>
  );
}

/* The notification preference lives in localStorage plus the browser's own
   permission — an external store, read like the theme is. */
const listeners = new Set<() => void>();

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}

function readSnapshot(): string {
  // Before the support check: an iPhone has no `Notification` at all until
  // the app is installed, and that is the thing to say.
  if (isIOS() && !isStandalone()) return "install";
  if (!notificationsSupported()) return "unsupported";
  let flag = "off";
  try {
    flag = localStorage.getItem(REST_NOTIFICATIONS_KEY) === "on" ? "on" : "off";
  } catch {
    // Storage blocked: the toggle just reads off.
  }
  return `${flag}|${Notification.permission}`;
}

function store(flag: "on" | "off") {
  try {
    localStorage.setItem(REST_NOTIFICATIONS_KEY, flag);
  } catch {}
  for (const notify of listeners) notify();
}

/**
 * Device-local like the theme: the permission is per device, so a profile
 * column would carry an intent the browser may have denied.
 */
function NotificationsRow() {
  const snapshot = useSyncExternalStore(subscribe, readSnapshot, () => "unsupported");
  if (snapshot === "unsupported") return null;

  const title = "Avisos en el móvil";
  if (snapshot === "install") {
    return (
      <Row title={title} sub="En iPhone, instala antes la app en la pantalla de inicio." />
    );
  }

  const [flag, permission] = snapshot.split("|");
  if (permission === "denied") {
    return (
      <Row
        title={title}
        sub="Los bloquea el navegador. Permítelos en los ajustes de este sitio."
      />
    );
  }
  return (
    <Row
      title={title}
      sub="La serie que toca y el fin del descanso, fuera de la app"
      value={
        <Toggle
          label={title}
          checked={flag === "on" && permission === "granted"}
          onChange={async (next) => {
            // The permission prompt must ride the tap that asked for it.
            store(
              next && (await Notification.requestPermission()) === "granted"
                ? "on"
                : "off",
            );
          }}
        />
      }
    />
  );
}
