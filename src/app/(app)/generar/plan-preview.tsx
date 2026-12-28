"use client";

import { ChevronDown } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { accentFor } from "@/components/day-accents";
import {
  ActionBar,
  Cta,
  Field,
  linkClass,
  List,
  Problem,
  Section,
} from "@/components/ui/kit";
import { Sheet } from "@/components/ui/sheet";
import { discardGeneratedProgram } from "@/lib/actions/ai";
import { activateProgram } from "@/lib/actions/onboarding";
import {
  DAY_INITIALS,
  formatDayFull,
  formatDayShort,
} from "@/lib/domain/calendar";

import type { Preview, PreviewPhase } from "./preview";

const parseKg = (raw: string | undefined) =>
  Number((raw ?? "").replace(",", "."));

function Phase({ phase, open }: { phase: PreviewPhase; open: boolean }) {
  return (
    <details open={open} className="group/phase">
      <summary className="flex min-h-15 cursor-pointer list-none items-center gap-3 py-2.5 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">
          <span className="block text-name">{phase.name}</span>
          <span className="num mt-0.5 block text-note text-mut">
            {phase.weeks} {phase.weeks === 1 ? "semana" : "semanas"}
            {phase.startsOn
              ? `, desde el ${formatDayShort(phase.startsOn)}`
              : ""}
          </span>
        </span>
        <ChevronDown
          aria-hidden
          size={22}
          strokeWidth={2.5}
          className="flex-none text-mut transition-transform group-open/phase:rotate-180"
        />
      </summary>
      <div className="pb-5">
        {phase.emphasis ? (
          <p className="text-note text-pretty">{phase.emphasis}</p>
        ) : null}
        {phase.warnings.map((w) => (
          <p
            key={w.title}
            className={`mt-2 text-note font-bold ${w.blocking ? "text-alert" : ""}`}
          >
            {w.title}
          </p>
        ))}
        <ol className="mt-3">
          {phase.days.map((d, i) => (
            <li key={i} className="flex min-h-9 items-center gap-3 text-note">
              <span className="w-4 flex-none font-bold text-mut">
                {DAY_INITIALS[i]}
              </span>
              <span
                aria-hidden
                className="h-5 w-3 flex-none rounded-[3px]"
                style={
                  d.group === "rest"
                    ? undefined
                    : { background: accentFor(d.group) }
                }
              />
              <span className="min-w-0 flex-1">
                <span className={d.group === "rest" ? "text-mut" : "font-bold"}>
                  {d.title}
                </span>
                {d.basic ? <span className="text-mut">, {d.basic}</span> : null}
              </span>
            </li>
          ))}
        </ol>
      </div>
    </details>
  );
}

/** The plan as phases and days, the RMs it still needs, and its start. */
export function PlanPreview({
  preview,
  currentName,
}: {
  preview: Preview;
  currentName: string;
}) {
  const router = useRouter();
  const [rms, setRms] = useState<Record<string, string>>({});
  const [sheet, setSheet] = useState<"start" | "discard" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const weeks = preview.phases.reduce((n, p) => n + p.weeks, 0);
  const blocked = preview.phases.some((p) =>
    p.warnings.some((w) => w.blocking),
  );
  const missing = preview.newLifts.some((l) => !(parseKg(rms[l.key]) > 0));

  function activate() {
    setError(null);
    start(async () => {
      const res = await activateProgram(
        preview.id,
        Object.fromEntries(
          preview.newLifts.map((l) => [l.key, parseKg(rms[l.key])]),
        ),
      );
      if (res.ok) router.push("/temporada");
      else setError(res.error ?? "No se ha podido empezar el plan.");
    });
  }

  function discard() {
    setError(null);
    start(async () => {
      const res = await discardGeneratedProgram(preview.id);
      if (res.ok) router.push("/temporada");
      else setError(res.error ?? "No se ha podido descartar.");
    });
  }

  return (
    <>
      <Section className="pb-2">
        <h2 className="text-head text-balance">{preview.name}</h2>
        <p className="num mt-2 text-note text-mut">
          {weeks} semanas
          {preview.startsOn
            ? `, desde el ${formatDayShort(preview.startsOn)}`
            : ""}
          . Todavía sin empezar.
        </p>
        {preview.goal ? (
          <p className="mt-3 text-note text-pretty">{preview.goal}</p>
        ) : null}
        <List className="mt-4 border-t-2 border-line">
          {preview.phases.map((p, i) => (
            <Phase key={p.id} phase={p} open={i === 0} />
          ))}
        </List>
      </Section>

      {preview.newLifts.length > 0 ? (
        <Section title="Te faltan estas RM">
          <p className="text-note text-mut">
            De ellas salen los pesos. Si dudas, pon una baja: subir es más fácil
            que recuperarse.
          </p>
          <div className="mt-4 flex flex-col gap-4">
            {preview.newLifts.map((l) => (
              <Field
                key={l.key}
                label={l.name}
                unit="kg"
                inputMode="decimal"
                value={rms[l.key] ?? ""}
                onChange={(e) =>
                  setRms((r) => ({ ...r, [l.key]: e.target.value }))
                }
              />
            ))}
          </div>
        </Section>
      ) : null}

      {preview.disposable ? (
        <div className="column pb-6">
          <button
            type="button"
            disabled={pending}
            onClick={() => setSheet("discard")}
            className={linkClass()}
          >
            Descartar este plan
          </button>
        </div>
      ) : null}

      <ActionBar>
        <Cta
          disabled={pending || blocked || missing}
          onClick={() => setSheet("start")}
        >
          {blocked
            ? "Este plan no se puede seguir"
            : missing
              ? "Pon las RM que faltan"
              : "Empezar este plan"}
        </Cta>
      </ActionBar>

      <Sheet
        open={sheet === "start"}
        onClose={() => setSheet(null)}
        title="Empezar este plan"
        footer={
          <Cta disabled={pending} onClick={activate}>
            {pending ? "Cambiando…" : "Empezarlo"}
          </Cta>
        }
      >
        <p className="text-note">
          {preview.startsOn
            ? `«${preview.name}» manda desde ya: su primer día es el ${formatDayFull(preview.startsOn).toLowerCase()}. `
            : ""}
          «{currentName}» queda guardado con sus sesiones y puedes volver a él
          desde Temporada. Las RM que ya tienes no cambian.
        </p>
        {error ? <Problem>{error}</Problem> : null}
      </Sheet>
      <Sheet
        open={sheet === "discard"}
        onClose={() => setSheet(null)}
        title="Descartar este plan"
        footer={
          <Cta disabled={pending} onClick={discard}>
            {pending ? "Descartando…" : "Descartarlo"}
          </Cta>
        }
      >
        <p className="text-note">
          Se borra y no se puede recuperar. Sigues con «{currentName}» como
          hasta ahora.
        </p>
        {error ? <Problem>{error}</Problem> : null}
      </Sheet>
    </>
  );
}
