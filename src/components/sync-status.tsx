"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { Cta, linkClass } from "@/components/ui/kit";
import { Sheet } from "@/components/ui/sheet";
import { cn } from "@/lib/cn";
import {
  clearSyncFailure,
  oldestPendingAt,
  onFlushResult,
  pendingOps,
  readSyncAlerts,
  type SyncAlerts,
} from "@/lib/offline/syncer";

interface Snapshot {
  pending: number;
  /** Whole days the oldest op has been waiting, at refresh time. */
  ageDays: number;
  /** Older than 24 h with the network up — no longer "just waiting". */
  stuck: boolean;
  alerts: SyncAlerts;
}

/**
 * The queue made visible. Renders nothing while everything is synced;
 * otherwise a few words that open the truth: waiting for network, stuck for
 * days, blocked by auth/programme, or rejected outright. Non-negotiable 8
 * says the history is the only irreplaceable thing — "weeks of sessions
 * live only in this phone" must never be silent.
 */
export function SyncStatus() {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [open, setOpen] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const [pending, oldestAt, alerts] = await Promise.all([
        pendingOps(),
        oldestPendingAt(),
        readSyncAlerts(),
      ]);
      const ageMs = oldestAt == null ? 0 : Date.now() - oldestAt;
      setSnap({
        pending,
        ageDays: Math.floor(ageMs / (24 * 3600 * 1000)),
        stuck: pending > 0 && ageMs > 24 * 3600 * 1000 && navigator.onLine,
        alerts,
      });
    } catch {
      // No IndexedDB (SSR pass, private mode): stay hidden.
    }
  }, []);

  useEffect(() => {
    // The initial read waits a tick: state lands from IndexedDB, never
    // synchronously inside the effect.
    void Promise.resolve().then(refresh);
    const off = onFlushResult(() => void refresh());
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      off();
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh]);

  if (!snap) return null;
  const { pending, ageDays, stuck, alerts } = snap;
  const rejected = alerts.failure;
  if (pending === 0 && !rejected) return null;

  const blocked = pending > 0 ? alerts.blocked?.error : undefined;
  const one = pending === 1;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          "num flex min-h-11 items-center text-[17px] font-bold whitespace-nowrap underline decoration-2 underline-offset-4",
          (rejected || stuck || blocked) && "text-alert",
        )}
      >
        {rejected ? `${rejected.opCount} sin guardar` : `${pending} sin subir`}
      </button>

      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={rejected ? "No se han guardado" : "Sin subir"}
        footer={
          rejected ? (
            <Cta
              onClick={() => {
                setOpen(false);
                void clearSyncFailure().then(refresh);
              }}
            >
              Entendido
            </Cta>
          ) : undefined
        }
      >
        {rejected ? (
          <p className="text-note">
            El servidor rechazó{" "}
            {rejected.opCount === 1 ? "un apunte" : `${rejected.opCount} apuntes`} y
            no se {rejected.opCount === 1 ? "va" : "van"} a subir. Motivo:{" "}
            {rejected.reasons[0]}.
          </p>
        ) : null}
        {pending > 0 ? (
          <p className={cn("text-note", rejected && "mt-4")}>
            {one ? "Hay un apunte" : `Hay ${pending} apuntes`} solo en este móvil
            {stuck
              ? ` desde hace ${ageDays === 1 ? "un día" : `${ageDays} días`}, aunque hay red. `
              : ". "}
            {blocked === "no_active_program"
              ? "Falta un plan activo: elígelo en Temporada → Cambiar de plan."
              : blocked === "not_authenticated"
                ? "La sesión ha caducado: abre cualquier pantalla para renovarla."
                : blocked === "bad_request"
                  ? "Esta versión de la app se ha quedado antigua: recárgala."
                  : stuck
                    ? "Algo lo está bloqueando. No borres la app ni sus datos."
                    : `Se ${one ? "sube solo" : "suben solos"} cuando hay red.`}
          </p>
        ) : null}
        {blocked === "no_active_program" ? (
          <Link href="/temporada" className={linkClass("mt-2")}>
            Ir a Temporada
          </Link>
        ) : blocked === "bad_request" ? (
          <button
            type="button"
            onClick={() => window.location.reload()}
            className={linkClass("mt-2")}
          >
            Recargar
          </button>
        ) : null}
      </Sheet>
    </>
  );
}
