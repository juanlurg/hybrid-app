import { cn } from "@/lib/cn";
import { formatDayShort, type IsoDate } from "@/lib/domain/calendar";
import type { SessionGroup } from "@/lib/domain/plan";

import type { MarkState, SeasonWeek } from "./season";

/**
 * One session as a mark: the kind of day is the hue, how it stands is the
 * shape — solid, half, outline, a thin line for what is still to come.
 */
export function Mark({
  group,
  state,
  onInk = false,
  className,
}: {
  group: SessionGroup;
  state: MarkState;
  /** Over the ink band, where running's blue needs its lighter step. */
  onInk?: boolean;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "relative block overflow-hidden rounded-[3px]",
        onInk && `k-${group}`,
        className,
      )}
      style={{ color: onInk ? "var(--tab-out)" : `var(--hue-${group})` }}
    >
      {state === "ahead" ? (
        <span className="absolute inset-x-0 top-1/2 h-[3px] -translate-y-1/2 bg-current" />
      ) : (
        <span
          className={cn(
            "absolute inset-0 rounded-[3px]",
            state === "done"
              ? "bg-current"
              : "inset-ring-[1.5px] inset-ring-current",
          )}
        />
      )}
      {state === "partial" ? (
        <span className="absolute inset-x-0 bottom-0 h-1/2 bg-current" />
      ) : null}
    </span>
  );
}

/** "4 hechas, 1 sin hacer": a stretch of marks in words. */
export function marksLabel(states: MarkState[]): string {
  const count = (state: MarkState) => states.filter((s) => s === state).length;
  const parts = [
    [count("done"), count("done") === 1 ? "hecha" : "hechas"],
    [count("partial"), "a medias"],
    [count("missed"), "sin hacer"],
    [count("ahead"), "por hacer"],
  ] as const;
  return parts
    .filter(([n]) => n > 0)
    .map(([n, word]) => `${n} ${word}`)
    .join(", ");
}

/**
 * The whole season, a column a week: strength at the bottom, running over
 * it, and a pointer on the week being lived.
 */
export function SeasonChart({
  weeks,
  current,
  endsOn,
}: {
  weeks: SeasonWeek[];
  /** Absolute week of today; null outside the season. */
  current: number | null;
  /** The race, or the last day without one. */
  endsOn: IsoDate;
}) {
  const at = current == null ? null : ((current - 0.5) / weeks.length) * 100;
  return (
    <span className="block">
      <span className="flex items-end gap-0.5">
        {weeks.map((w) => (
          <span
            key={w.absoluteWeek}
            className="flex min-w-0 flex-1 flex-col-reverse gap-0.5"
          >
            {(["strength", "run"] as const).flatMap((group) =>
              w.marks
                .filter((m) => m.day.group === group)
                .map((m) => (
                  <Mark
                    key={m.day.date}
                    group={group}
                    state={m.state}
                    onInk
                    className="h-4"
                  />
                )),
            )}
          </span>
        ))}
      </span>
      <span className="relative mt-1.5 block h-9 text-note font-semibold">
        {at == null ? null : (
          <>
            <svg
              aria-hidden
              viewBox="0 0 12 8"
              className="absolute top-0 h-2 w-3 -translate-x-1/2 fill-current"
              style={{ left: `${at}%` }}
            >
              <path d="M6 0l6 8H0z" />
            </svg>
            <span
              className="absolute top-3 -translate-x-1/2 font-bold"
              style={{ left: `clamp(16px, ${at}%, calc(100% - 16px))` }}
            >
              Hoy
            </span>
          </>
        )}
        {at == null || at < 62 ? (
          <span className="num absolute top-3 right-0 text-mut">
            {formatDayShort(endsOn)}
          </span>
        ) : null}
      </span>
    </span>
  );
}

/** What the shapes mean, once. */
export function MarksKey() {
  const items = [
    ["strength", "done", "Fuerza"],
    ["run", "done", "Carrera"],
    ["strength", "missed", "Sin hacer"],
  ] as const;
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-1 text-note font-semibold">
      {items.map(([group, state, label]) => (
        <li key={label} className="flex items-center gap-2">
          <Mark group={group} state={state} onInk className="h-4 w-2.5" />
          {label}
        </li>
      ))}
    </ul>
  );
}
