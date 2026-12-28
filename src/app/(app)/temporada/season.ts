import type { LoadedAthlete } from "@/lib/data/athlete";
import {
  addDays,
  dateForPhaseDay,
  daysBetween,
  type IsoDate,
} from "@/lib/domain/calendar";
import {
  asTrained,
  resolveWeek,
  type PhaseRow,
  type ResolvedDay,
  type SessionRow,
} from "@/lib/domain/plan";

/** How a session that counts stands: to come, or gone by one way or another. */
export type MarkState = "done" | "partial" | "missed" | "ahead";

export interface SeasonMark {
  day: ResolvedDay;
  state: MarkState;
}

export interface SeasonWeek {
  absoluteWeek: number;
  phase: PhaseRow;
  /** Inside the phase. */
  week: number;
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
        absoluteWeek,
        phase,
        week,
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
