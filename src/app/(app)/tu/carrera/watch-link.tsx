"use client";

import { ExternalLink } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Cta, Field, linkClass, Problem, Row, Section } from "@/components/ui/kit";
import { SheetButton } from "@/components/ui/sheet";
import { linkWatch, unlinkWatch } from "@/lib/actions/watch";
import { formatDayShort, type IsoDate } from "@/lib/domain/calendar";

import { attempt } from "../use-profile";

/** The intervals.icu link: two steps to make it, one row once it is there. */
export function WatchLink({
  watch,
}: {
  watch: { syncedOn: IsoDate | null; error: string | null } | null;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [key, setKey] = useState("");
  const [error, setError] = useState<string | null>(null);

  function change(action: () => ReturnType<typeof linkWatch>) {
    setError(null);
    start(async () => {
      const problem = await attempt(action);
      if (problem) return setError(problem);
      setKey("");
      router.refresh();
    });
  }

  if (watch) {
    return (
      <Section title="Reloj" className="above-nav">
        <Row
          title={watch.error ? "Algo ha fallado" : "Conectado"}
          sub={
            watch.error ? (
              <span className="font-bold text-alert">{watch.error}</span>
            ) : watch.syncedOn ? (
              `Carreras enviadas el ${formatDayShort(watch.syncedOn)}`
            ) : (
              "Las carreras salen hoy"
            )
          }
        />
        <p className="text-note text-mut">
          Las carreras de los próximos 7 días van solas al reloj, y las que hagas
          vuelven apuntadas.
        </p>
        <SheetButton
          label="Desconectar"
          title="¿Desconectar el reloj?"
          className={linkClass("mt-2")}
          footer={
            <Cta disabled={pending} onClick={() => change(unlinkWatch)}>
              Desconectar
            </Cta>
          }
        >
          <p className="text-note text-mut">
            Se quitan del reloj las carreras que vienen. Lo que ya has corrido se
            queda. Para volver a conectarlo hará falta la clave.
          </p>
          {error ? <Problem>{error}</Problem> : null}
        </SheetButton>
      </Section>
    );
  }

  return (
    <Section title="Reloj" className="above-nav">
      <p className="text-note text-mut">
        Con una cuenta de intervals.icu, tus carreras llegan solas al reloj y
        vuelven apuntadas.
      </p>
      <form
        className="mt-4"
        onSubmit={(e) => {
          e.preventDefault();
          change(() => linkWatch(key));
        }}
      >
        <p className="text-name">1. Copia tu clave</p>
        <p className="mt-0.5 text-note text-mut">
          Está al final de sus ajustes, en «Developer Settings», como «API Key».
        </p>
        <a
          href="https://intervals.icu/settings"
          target="_blank"
          rel="noreferrer"
          className={linkClass()}
        >
          Abrir intervals.icu
          <ExternalLink aria-hidden size={16} strokeWidth={2.5} />
        </a>
        <p className="mt-3 text-name">2. Pégala aquí</p>
        <div className="mt-2">
          <Field
            label="Clave de intervals.icu"
            type="password"
            value={key}
            autoComplete="off"
            onChange={(e) => setKey(e.target.value)}
          />
        </div>
        {error ? <Problem>{error}</Problem> : null}
        <div className="mt-4 flex">
          <Cta type="submit" disabled={pending || !key.trim()}>
            {pending ? "Conectando" : "Conectar"}
          </Cta>
        </div>
      </form>
    </Section>
  );
}
