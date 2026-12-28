import { Check, ChevronDown, Moon } from "lucide-react";
import Link from "next/link";

import { GROUP_LABEL } from "@/components/day-accents";
import { SyncStatus } from "@/components/sync-status";
import { cn } from "@/lib/cn";
import type { DayState, WeekDay, WeekView } from "@/lib/data/week";
import { DAY_INITIALS, type IsoDate } from "@/lib/domain/calendar";
import type { ResolvedDay } from "@/lib/domain/plan";

export const STATE_LABEL: Record<DayState, string> = {
  planned: "",
  in_progress: "a medias",
  done: "hecha",
  partial: "hecha en parte",
  skipped: "saltada",
  missed: "sin hacer",
};

/** Where a day of the plan lives. Today is the front page. */
export function dayHref(date: IsoDate, today: IsoDate): string {
  return date === today ? "/" : `/dia/${date}`;
}

/** What a day holds, in the width of a tab: its letter or its minutes. */
function tabFigure(day: ResolvedDay) {
  if (day.group === "rest") {
    return <Moon aria-hidden size={17} strokeWidth={2.5} />;
  }
  if (day.group === "strength") return day.slot?.key ?? "";
  return day.estimatedMinutes > 0 ? `${day.estimatedMinutes}′` : "·";
}

function DayTab({
  item,
  open,
  today,
}: {
  item: WeekDay;
  open: boolean;
  today: IsoDate;
}) {
  const { day, state, isToday } = item;
  // Not done and not going to be: the tab keeps its outline and loses its fill.
  const hollow = !open && (state === "missed" || state === "skipped");
  return (
    <Link
      href={dayHref(day.date, today)}
      aria-current={open ? "date" : undefined}
      aria-label={[
        `${day.dayLabel} ${day.dateLabel}`,
        day.group === "mobility" ? GROUP_LABEL.mobility : day.title,
        STATE_LABEL[state],
      ]
        .filter(Boolean)
        .join(", ")}
      className={cn(
        "relative flex flex-col items-center gap-0.5 rounded-md pt-1.5",
        `k-${day.group}`,
        open
          ? "tab-open h-15 rounded-b-none bg-tab-on text-on-tab-on"
          : hollow
            ? "h-13 text-(--tab-out) inset-ring-2 inset-ring-(--tab-out)"
            : "h-13 bg-tab text-on-tab",
      )}
    >
      <span className="flex items-center gap-0.5 text-[13px] leading-none font-semibold">
        {isToday ? "Hoy" : DAY_INITIALS[day.dayIndex]}
        {state === "done" || state === "partial" ? (
          <Check aria-hidden size={13} strokeWidth={3.5} />
        ) : null}
      </span>
      <span className="num flex h-6 items-center text-[19px] leading-none font-extrabold tracking-[-0.02em]">
        {tabFigure(day)}
      </span>
    </Link>
  );
}

/**
 * The band over every day: the week, and its seven days as tabs. The open
 * day runs into the page below; the week line unfolds the whole week.
 */
export function DayBand({
  view,
  selected,
  today,
}: {
  view: WeekView;
  selected: IsoDate;
  today: IsoDate;
}) {
  const selectedDay = view.days.find((d) => d.day.date === selected);
  const holdsToday = view.days.some((d) => d.isToday);
  return (
    // The week line scrolls away; the tabs stay.
    <div className="k-ink sticky -top-12 z-20 bg-field text-on">
      <div className="mx-auto w-full max-w-[600px]">
        <div className="flex h-12 items-center justify-between gap-3 pr-4 pl-[22px]">
          <Link
            href={`/semana?semana=${view.absoluteWeek}`}
            className="num flex h-full items-center gap-1.5 text-[17px] font-bold"
          >
            Semana {view.week} de {view.phase.weeks}
            <ChevronDown aria-hidden size={18} strokeWidth={3} />
          </Link>
          <div className="flex items-center gap-3">
            <SyncStatus />
            {holdsToday ? null : (
              <Link
                href="/"
                className="flex h-full min-h-11 items-center text-[17px] font-bold underline decoration-2 underline-offset-4"
              >
                Hoy
              </Link>
            )}
          </div>
        </div>
        <nav aria-label="Días de la semana" className="grid h-15 grid-cols-7 gap-1 px-2">
          {view.days.map((item) => (
            <DayTab
              key={item.day.date}
              item={item}
              open={item.day.date === selected}
              today={today}
            />
          ))}
        </nav>
      </div>
      {/* In dark the open tab is the only colour up here: its line ties it
          to the page. In light the line is the page's own field. */}
      <div
        aria-hidden
        className={cn("h-1", selectedDay && `k-${selectedDay.day.group}`)}
        style={{ background: "var(--edge)" }}
      />
    </div>
  );
}
