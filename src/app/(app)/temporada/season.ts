import type { LoadedAthlete } from "@/lib/data/athlete";
import {
  addDays,
  dateForPhaseDay,
  daysBetween,
  formatMonth,
  type IsoDate,
} from "@/lib/domain/calendar";
import {
  asTrained,
  resolveWeek,
  type ResolvedDay,
  type SessionGroup,
  type SessionRow,
} from "@/lib/domain/plan";

/** How a session that counts stands: to come, or gone by one way or another. */
export type MarkState = "done" | "partial" | "missed" | "ahead";

export interface SeasonMark {
  day: ResolvedDay;
  state: MarkState;
}

export interface SeasonWeek {
  startsOn: IsoDate;
  marks: SeasonMark[];
}

export const sessionKey = (date: string, slotId: string | null) =>
  `${date}|${slotId ?? ""}`;

/**
 * The season as planned with what happened on it. Only strength and running
 * are drawn: the mobility block is daily and not training, and rest is not
 * something to comply with. An optional day shows once it is trained and
 * never before — it is suggested, not owed. Today is still to come until it
 * is closed: a session pending at nine in the morning is not a miss.
 */
export function seasonByWeek(
  { ctx, config, today }: LoadedAthlete,
  sessions: SessionRow[],
): SeasonWeek[] {
  const statusOf = new Map(
    sessions.map((s) => [sessionKey(s.scheduled_on, s.slot_id), s.status]),
  );
  const weeks: SeasonWeek[] = [];
  for (const phase of ctx.phases) {
    for (let week = 1; week <= phase.weeks; week++) {
      const absoluteWeek = weeks.length + 1;
      const marks: SeasonMark[] = [];
      const opts = { ctx, config, phase, week, absoluteWeek };
      for (const day of resolveWeek({ ...opts, ctx: asTrained(opts, sessions) })) {
        if (!day.slot || (day.group !== "strength" && day.group !== "run"))
          continue;
        const status = statusOf.get(sessionKey(day.date, day.slot.id));
        const trained = status === "done" || status === "partial";
        if (day.optional && !trained) continue;
        marks.push({
          day,
          state: trained
            ? status
            : status === "skipped" || day.date < today
              ? "missed"
              : "ahead",
        });
      }
      weeks.push({
        startsOn: dateForPhaseDay(
          { startsOn: phase.starts_on as IsoDate },
          week,
          0,
        ),
        marks,
      });
    }
  }
  return weeks;
}

export interface CalendarMonth {
  /** "2026-12", what the address says. */
  key: string;
  name: string;
  /** Whole weeks, Monday first. */
  days: {
    date: IsoDate;
    session: { title: string; group: SessionGroup; state: MarkState } | null;
  }[];
}

/**
 * The season by months, each in whole weeks: a week between two months is in
 * both, so the first of a month is always found under its name.
 */
export function seasonByMonth(weeks: SeasonWeek[]): CalendarMonth[] {
  const months = new Map<string, CalendarMonth>();
  for (const { startsOn, marks } of weeks) {
    const markOn = new Map(marks.map((m) => [m.day.date, m]));
    const days = Array.from({ length: 7 }, (_, i) => {
      const date = addDays(startsOn, i);
      const mark = markOn.get(date);
      return {
        date,
        session: mark
          ? { title: mark.day.title, group: mark.day.group, state: mark.state }
          : null,
      };
    });
    for (const key of new Set(days.map((d) => d.date.slice(0, 7)))) {
      const month = months.get(key) ?? {
        key,
        name: formatMonth(`${key}-01`),
        days: [],
      };
      month.days.push(...days);
      months.set(key, month);
    }
  }
  return [...months.values()];
}

/**
 * How much of the plan of the last weeks was done, 0–100; a session done in
 * part is half. Null while nothing has gone by. Optional days neither add
 * nor subtract, trained or not.
 */
export function adherence(
  weeks: SeasonWeek[],
  today: IsoDate,
  lastDays: number,
): number | null {
  const since = addDays(today, -lastDays);
  const gone = weeks
    .flatMap((w) => w.marks)
    .filter(
      ({ day, state }) =>
        state !== "ahead" &&
        !day.optional &&
        day.date > since &&
        day.date <= today,
    );
  if (gone.length === 0) return null;
  const credit = gone.reduce(
    (n, m) => n + (m.state === "done" ? 1 : m.state === "partial" ? 0.5 : 0),
    0,
  );
  return Math.round((credit / gone.length) * 100);
}

export interface Headline {
  figure: string;
  text: string;
}

function countdown(days: number): [string, string] {
  if (days < 14) return [String(days), days === 1 ? "día" : "días"];
  return [String(Math.ceil(days / 7)), "semanas"];
}

/** The one figure the season comes down to today. */
export function headlineFor(athlete: LoadedAthlete): Headline {
  const { ctx, today, placement, seasonWeeks } = athlete;
  const { program } = ctx;
  const startsOn = ctx.phases[0].starts_on as IsoDate;

  const toStart = daysBetween(today, startsOn);
  if (toStart > 0) {
    const [figure, unit] = countdown(toStart);
    return { figure, text: `${unit} para empezar la temporada` };
  }

  const toRace = program.race_on
    ? daysBetween(today, program.race_on as IsoDate)
    : -1;
  const race = /^media marat/i.test(program.race_name ?? "")
    ? "la media maratón"
    : "la carrera";
  if (toRace === 0) return { figure: "Hoy", text: race };
  if (toRace > 0) {
    const [figure, unit] = countdown(toRace);
    return { figure, text: `${unit} para ${race}` };
  }

  if (placement.date !== today) {
    return {
      figure: String(seasonWeeks),
      text: "semanas. Temporada terminada",
    };
  }
  return {
    figure: String(placement.absoluteWeek),
    text: `de ${seasonWeeks} semanas de temporada`,
  };
}
