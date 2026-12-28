"use client";

import { Download } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useState, useTransition } from "react";

import { Cta, ctaClass, linkClass, Problem } from "@/components/ui/kit";
import { Sheet } from "@/components/ui/sheet";
import { Toast } from "@/components/ui/toast";
import { clearHistory } from "@/lib/actions/profile";

import { attempt } from "../use-profile";

/**
 * A plain link, so the browser owns the download and says how it went. The
 * page only reads the new date back once the file has had time to leave.
 */
export function DownloadBackup() {
  const router = useRouter();
  return (
    <a
      href="/api/export"
      download
      onClick={() => setTimeout(() => router.refresh(), 3000)}
      className={ctaClass()}
    >
      <Download aria-hidden size={24} strokeWidth={2.5} />
      Descargar copia
    </a>
  );
}

/** The one thing here that cannot be undone: the copy goes first. */
export function WipeHistory({ sessions }: { sessions: number }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const dismiss = useCallback(() => setToast(null), []);

  const what = sessions === 1 ? "1 sesión" : `${sessions} sesiones`;

  function wipe() {
    setError(null);
    start(async () => {
      const problem = await attempt(clearHistory);
      if (problem) return setError(problem);
      setOpen(false);
      setToast("Historial borrado");
      router.refresh();
    });
  }

  return (
    <>
      {sessions > 0 ? (
        <div className="mt-10 border-t-2 border-line pt-3">
          <button
            type="button"
            onClick={() => setOpen(true)}
            className={linkClass("text-alert")}
          >
            Borrar historial
          </button>
        </div>
      ) : null}
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={`¿Borrar ${what}?`}
        footer={
          <>
            <Cta
              tone="quiet"
              disabled={pending}
              onClick={wipe}
              className="text-alert"
            >
              Borrar
            </Cta>
            <DownloadBackup />
          </>
        }
      >
        <p className="text-note">
          Se borran todas las series y carreras apuntadas esta temporada, y no se
          pueden recuperar. Descarga antes la copia.
        </p>
        <p className="mt-2 text-note text-mut">
          Tus RM, el plan y las temporadas anteriores se quedan.
        </p>
        {error ? <Problem>{error}</Problem> : null}
      </Sheet>
      <Toast message={toast} onDismiss={dismiss} />
    </>
  );
}
