import { Check, ChevronDown } from "lucide-react";
import Link from "next/link";

import { List, Section } from "@/components/ui/kit";
import { cn } from "@/lib/cn";
import { addDays, formatDayShort, type IsoDate } from "@/lib/domain/calendar";
import type { PhaseRow, ProgramRow } from "@/lib/domain/plan";

/**
 * The season's phases in order and the race at the end of them. The current
 * one is open; any other opens in place.
 */
export function PhasesSection({
  phases,
  program,
  current,
  today,
}: {
  phases: PhaseRow[];
  program: ProgramRow;
  /** Absolute week of today; null outside the season. */
  current: number | null;
  today: IsoDate;
}) {
  return (
    <Section title="Las fases">
      <List>
        {phases.map((phase, i) => {
          const first = 1 + phases.slice(0, i).reduce((n, p) => n + p.weeks, 0);
          const startsOn = phase.starts_on as IsoDate;
          const endsOn = addDays(startsOn, phase.weeks * 7 - 1);
          const isCurrent =
            current != null &&
            current >= first &&
            current < first + phase.weeks;
          const why = [phase.emphasis, phase.notes]
            .filter(Boolean)
            .map((t) => (/[.!?]$/.test(t) ? t : `${t}.`));
          return (
            <details key={phase.id} open={isCurrent} className="group/phase">
              <summary className="flex min-h-15 cursor-pointer list-none items-center gap-3 py-2.5 [&::-webkit-details-marker]:hidden">
                <span className="min-w-0 flex-1">
                  <span
                    className={cn(
                      "block",
                      isCurrent ? "text-lead" : "text-name",
                    )}
                  >
                    {phase.name}
                  </span>
                  <span className="num mt-0.5 block text-note text-mut">
                    {isCurrent
                      ? `Semana ${current - first + 1} de ${phase.weeks}, hasta el ${formatDayShort(endsOn)}`
                      : `${phase.weeks} semanas, del ${formatDayShort(startsOn)} al ${formatDayShort(endsOn)}`}
                  </span>
                </span>
                {endsOn < today ? (
                  <Check
                    role="img"
                    aria-label="Terminada"
                    size={22}
                    strokeWidth={3}
                    className="flex-none"
                  />
                ) : null}
                <ChevronDown
                  aria-hidden
                  size={22}
                  strokeWidth={2.5}
                  className="flex-none text-mut transition-transform group-open/phase:rotate-180"
                />
              </summary>
              <div className="pb-5">
                {why.map((text) => (
                  <p key={text} className="mb-2 text-note text-pretty">
                    {text}
                  </p>
                ))}
                {phase.priority ? (
                  <p className="text-note text-pretty">
                    <span className="font-bold">Si falta un día, </span>
                    guarda en este orden:{" "}
                    {phase.priority.split(/\s*>\s*/).join(", ")}.
                  </p>
                ) : null}
                <nav
                  aria-label={`Semanas de ${phase.name}`}
                  className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(44px,1fr))] gap-1.5"
                >
                  {Array.from({ length: phase.weeks }, (_, w) => (
                    <Link
                      key={w}
                      href={`/semana?semana=${first + w}`}
                      aria-label={`Semana ${w + 1}`}
                      aria-current={first + w === current ? "date" : undefined}
                      className={cn(
                        "num flex h-11 items-center justify-center rounded-md text-note font-bold",
                        first + w === current
                          ? "bg-cta text-on-cta"
                          : "bg-well",
                      )}
                    >
                      {w + 1}
                    </Link>
                  ))}
                </nav>
              </div>
            </details>
          );
        })}
        {program.race_on ? (
          <div className="flex min-h-15 items-center gap-3 py-2.5">
            <span
              aria-hidden
              className="h-4 w-4 flex-none rounded-full bg-run"
            />
            <span className="min-w-0 flex-1 text-name">
              {program.race_name || "Carrera"}
            </span>
            <span className="num flex-none text-note font-semibold text-mut">
              {formatDayShort(program.race_on)}
            </span>
          </div>
        ) : null}
      </List>
    </Section>
  );
}
