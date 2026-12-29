"use client";

import { ChevronLeft, ChevronRight, X } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type { ReactNode } from "react";

import { dayHref } from "@/components/day/day-band";
import { cn } from "@/lib/cn";
import {
  DAY_INITIALS,
  formatDayFull,
  formatDayShort,
  type IsoDate,
} from "@/lib/domain/calendar";
import type { SessionGroup } from "@/lib/domain/plan";

import type { CalendarMonth, MarkState } from "./season";

const STATE_WORD: Record<MarkState, string> = {
  done: "hecha",
  partial: "a medias",
  missed: "sin hacer",
  ahead: "pendiente",
};

/** How a session stands, as the tile under its date: in the hue around it. */
function Tile({ state, className }: { state: MarkState; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "absolute text-(--tab-out)",
        state === "done" && "bg-current",
        state === "partial" && "bg-current opacity-40",
        state === "missed" && "border-2 border-dashed border-current",
        state === "ahead" && "opacity-40 inset-ring-2 inset-ring-current",
        className,
      )}
    />
  );
}

function Cross({ className }: { className?: string }) {
  return (
    <X
      aria-hidden
      size={16}
      strokeWidth={4}
      className={cn("text-alert", className)}
    />
  );
}

function Swatch({ group, state }: { group: SessionGroup; state: MarkState }) {
  return (
    <span className={cn("relative h-4 w-3", `k-${group}`)}>
      <Tile state={state} className="inset-0 rounded-[3px]" />
    </span>
  );
}

function Key({ label, children }: { label: string; children: ReactNode }) {
  return (
    <li className="flex items-center gap-2">
      <span className="flex gap-0.5">{children}</span>
      {label}
    </li>
  );
}

function Step({
  label,
  to,
  onStep,
  children,
}: {
  label: string;
  to: CalendarMonth | undefined;
  onStep: (month: CalendarMonth) => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={!to}
      onClick={() => to && onStep(to)}
      className="flex h-12 w-12 flex-none items-center justify-center rounded-md bg-well disabled:opacity-40"
    >
      {children}
    </button>
  );
}

/**
 * The season a month at a time, Monday to Sunday: the kind of session is the
 * hue of its date, how it stands is the shape. A date opens its day.
 */
export function SeasonCalendar({
  months,
  current,
  today,
}: {
  months: CalendarMonth[];
  /** Key of the month it opens on. */
  current: string;
  today: IsoDate;
}) {
  // In the address, so coming back from a day finds the month it was left on.
  const asked = useSearchParams().get("mes");
  const index = (key: string | null) => months.findIndex((m) => m.key === key);
  const at = index(asked) === -1 ? index(current) : index(asked);
  const month = months[at];
  // Before the season and after it there is no today to go back to.
  const inSeason = months[index(current)].days.some((d) => d.date === today);

  function show(key: string) {
    window.history.replaceState(
      null,
      "",
      key === current ? "/temporada" : `/temporada?mes=${key}`,
    );
  }

  return (
    <div>
      <div className="flex items-center gap-2">
        <h2 aria-live="polite" className="min-w-0 flex-1 text-lead">
          {month.name}
        </h2>
        {month.key !== current && inSeason ? (
          <button
            type="button"
            onClick={() => show(current)}
            className="min-h-12 flex-none px-2 text-note font-bold underline decoration-2 underline-offset-4"
          >
            Hoy
          </button>
        ) : null}
        <Step label="Mes anterior" to={months[at - 1]} onStep={(m) => show(m.key)}>
          <ChevronLeft aria-hidden size={24} strokeWidth={2.75} />
        </Step>
        <Step label="Mes siguiente" to={months[at + 1]} onStep={(m) => show(m.key)}>
          <ChevronRight aria-hidden size={24} strokeWidth={2.75} />
        </Step>
      </div>

      <div className="num -mx-[3px] mt-3 grid grid-cols-7 text-center">
        {DAY_INITIALS.map((d) => (
          <span key={d} aria-hidden className="pb-1 text-small text-mut">
            {d}
          </span>
        ))}
        {month.days.map(({ date, session }, i) => {
          const isToday = date === today;
          // Said once, where the month on the grid is another or changes.
          const says = i === 0 ? date.slice(0, 7) !== month.key : date.endsWith("-01");
          return (
            <Link
              key={date}
              href={dayHref(date, today)}
              prefetch={false}
              aria-current={isToday ? "date" : undefined}
              aria-label={[
                formatDayFull(date),
                ...(session ? [session.title, STATE_WORD[session.state]] : []),
              ].join(", ")}
              className={cn(
                "relative flex h-12 flex-col items-center justify-center",
                session ? "text-name" : "text-note text-mut",
              )}
            >
              {isToday ? (
                <span className="absolute inset-0 rounded-lg inset-ring-3 inset-ring-on" />
              ) : null}
              {session ? (
                <span className={`k-${session.group}`}>
                  <Tile
                    state={session.state}
                    className={cn(
                      "rounded-md",
                      isToday ? "inset-[5px]" : "inset-[3px]",
                    )}
                  />
                </span>
              ) : null}
              <span
                className={cn(
                  "relative flex flex-col leading-none",
                  session?.state === "done" && "text-field",
                  session?.state === "ahead" &&
                    `k-${session.group} text-(--tab-out)`,
                )}
              >
                {Number(date.slice(8))}
                {says ? (
                  <span className="text-small leading-none">
                    {formatDayShort(date).split(" ")[1]}
                  </span>
                ) : null}
              </span>
              {session?.state === "missed" ? (
                <Cross className="absolute top-0 right-0 rounded-full bg-field" />
              ) : null}
            </Link>
          );
        })}
      </div>

      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-note font-semibold">
        <Key label="Fuerza">
          <Swatch group="strength" state="done" />
        </Key>
        <Key label="Carrera">
          <Swatch group="run" state="done" />
        </Key>
        <Key label="A medias">
          <Swatch group="strength" state="partial" />
          <Swatch group="run" state="partial" />
        </Key>
        <Key label="Sin hacer">
          <Cross />
        </Key>
        <Key label="Pendiente">
          <Swatch group="strength" state="ahead" />
          <Swatch group="run" state="ahead" />
        </Key>
      </ul>
    </div>
  );
}
