import { ChevronLeft, ChevronRight, ChevronUp } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { GROUP_LABEL } from "@/components/day-accents";
import {
  dayHref,
  isUnlogged,
  STATE_LABEL,
  StateMark,
} from "@/components/day/day-band";
import { ActionBar, CtaLink, Screen } from "@/components/ui/kit";
import { cn } from "@/lib/cn";
import { requireAthlete } from "@/lib/data/athlete";
import { loadWeek, type ExtraSession, type WeekDay } from "@/lib/data/week";
import { DAY_INITIALS, formatDayShort, type IsoDate } from "@/lib/domain/calendar";
import { weightLabelFor, type ResolvedDay } from "@/lib/domain/plan";
import { createClient } from "@/lib/supabase/server";

/**
 * The first basic as it was lifted, by session: the plan resolves with
 * today's RM, so a day already done says what its bar really carried.
 */
async function liftedBasics(days: WeekDay[]): Promise<Map<string, number>> {
  const done = days.flatMap(({ day, session, state }) =>
    session && day.primary && (state === "done" || state === "partial")
      ? [{ sessionId: session.id, exerciseId: day.primary.id }]
      : [],
  );
  if (done.length === 0) return new Map();
  const supabase = await createClient();
  const { data } = await supabase
    .from("set_logs")
    .select("session_id, weight_kg")
    .in("session_id", done.map((d) => d.sessionId))
    .in("program_exercise_id", done.map((d) => d.exerciseId))
    .not("weight_kg", "is", null)
    .order("weight_kg");
  // Ascending, so the heaviest set of each session is the one that stays.
  return new Map((data ?? []).map((l) => [l.session_id, Number(l.weight_kg)]));
}

/** What a day asks, in one line. */
function detailOf({ day, session }: WeekDay, lifted: Map<string, number>): ReactNode {
  if (day.group === "strength" && day.primary) {
    const kg = session ? lifted.get(session.id) : undefined;
    return (
      // A long name gives way; its weight never does.
      <span className="flex gap-1.5">
        <span className="truncate">{day.primary.name}</span>
        <span className="flex-none">
          {kg == null ? day.primary.weightLabel : weightLabelFor(day.primary.loadMode, kg)}
        </span>
      </span>
    );
  }
  if (day.group === "run") {
    const what = (day.prescription || day.subtitle).replaceAll("'", "′");
    // "55' Z2" already says its 55 minutes; "3×8' Z4" does not say its 45.
    const said = new RegExp(`(^|\\D)${day.estimatedMinutes}′`).test(what);
    return day.estimatedMinutes > 0 && !said
      ? `${day.estimatedMinutes}′ · ${what}`
      : what;
  }
  if (day.group === "mobility") return `${day.estimatedMinutes}′`;
  // The first half of "Z1 30-40′ o caminata · construye la base".
  return day.subtitle.split(" · ")[0];
}

function Band({
  item,
  detail,
  extras,
  today,
}: {
  item: WeekDay;
  detail: ReactNode;
  extras: ExtraSession[];
  today: IsoDate;
}) {
  const { day, state, isToday } = item;
  return (
    <Link
      href={dayHref(day.date, today)}
      aria-current={isToday ? "date" : undefined}
      className={cn(
        "flex min-h-14 flex-1 items-center border-t-2 border-line bg-field py-1 text-on first:border-t-0",
        `k-${day.group}`,
      )}
    >
      <span className="column flex items-center gap-4">
        <span
          className={cn(
            "num -ml-2 flex w-12 flex-none flex-col items-center rounded-md py-1",
            isToday && "bg-cta text-on-cta",
          )}
        >
          <span className="text-small leading-none">
            {isToday ? "Hoy" : DAY_INITIALS[day.dayIndex]}
          </span>
          <span className="mt-0.5 text-lead leading-none">
            {Number(day.date.slice(8))}
          </span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-lead text-fig">{titleOf(day)}</span>
          {detail ? (
            <span className="num block truncate text-note text-mut">{detail}</span>
          ) : null}
          {extras.length > 0 ? (
            <span className="num block truncate text-note font-bold">
              {extras
                .map((x) =>
                  x.durationSeconds
                    ? `+ ${x.title} ${Math.round(x.durationSeconds / 60)}′`
                    : `+ ${x.title}`,
                )
                .join(" ")}
            </span>
          ) : null}
        </span>
        <span className="flex flex-none items-center gap-1 text-note font-bold">
          <StateMark state={state} size={18} />
          {STATE_LABEL[state] ||
            (isUnlogged(item, today) ? "sin apuntar" : null) ||
            (day.optional && !/opcional/i.test(day.title) ? "opcional" : null)}
        </span>
      </span>
    </Link>
  );
}

/** The plan calls a mobility day "Descanso": it is a rest from training. */
function titleOf(day: ResolvedDay): string {
  return day.group === "mobility" ? GROUP_LABEL.mobility : day.title;
}

/** One step along the season; at its ends the arrow stays, spent. */
function Step({
  to,
  label,
  children,
}: {
  to: number | null;
  label: string;
  children: ReactNode;
}) {
  const classes = "flex h-12 w-12 flex-none items-center justify-center rounded-md bg-well";
  return to == null ? (
    <span aria-hidden className={cn(classes, "opacity-40")}>
      {children}
    </span>
  ) : (
    // Replaced, so back leaves the week instead of walking through them.
    <Link href={`/semana?semana=${to}`} replace aria-label={label} className={classes}>
      {children}
    </Link>
  );
}

/**
 * The week unfolded out of the band over a day: its seven days, each on its
 * field, one tap from being opened.
 */
export default async function SemanaPage({
  searchParams,
}: {
  searchParams: Promise<{ semana?: string | string[] }>;
}) {
  const athlete = await requireAthlete();
  const { today, seasonWeeks } = athlete;
  const current = athlete.placement.absoluteWeek;

  const { semana } = await searchParams;
  const asked = Number.parseInt(String(semana), 10);
  const absoluteWeek = Number.isNaN(asked)
    ? current
    : Math.min(Math.max(1, asked), seasonWeeks);

  const view = await loadWeek(athlete, absoluteWeek);
  if (!view) notFound();
  const { days, phase, week } = view;
  const monday = days[0].day.date;
  const lifted = await liftedBasics(days);

  const planned = days.some((d) => d.day.slot);
  const ended = days[6].day.date < today;
  const different = [
    days[0].day.isDeload ? "descarga" : null,
    days.some((d) => d.day.isRetest) ? "re-test" : null,
  ].filter(Boolean);

  return (
    <Screen>
      <header className="k-ink sticky top-0 z-20 bg-field pt-[env(safe-area-inset-top)] text-on">
        <div className="mx-auto flex h-17 w-full max-w-[600px] items-center gap-2 pr-4 pl-[22px]">
          <Link
            href={absoluteWeek === current ? "/" : `/dia/${monday}`}
            aria-label={`Semana ${week} de ${phase.weeks}. Plegar la semana`}
            className="num flex h-full min-w-0 flex-1 flex-col justify-center"
          >
            <h1 className="flex items-center gap-1.5 text-[17px] leading-tight font-bold">
              Semana {week} de {phase.weeks}
              <ChevronUp aria-hidden size={18} strokeWidth={3} />
            </h1>
            <span className="truncate text-small text-mut">
              {formatDayShort(monday)} – {formatDayShort(days[6].day.date)}
              {different.length > 0 ? ` · ${different.join(" y ")}` : ""}
            </span>
          </Link>
          {absoluteWeek === current ? null : (
            <Link
              href="/semana"
              replace
              className="flex min-h-12 flex-none items-center px-2 text-[17px] font-bold underline decoration-2 underline-offset-4"
            >
              Hoy
            </Link>
          )}
          <Step to={absoluteWeek > 1 ? absoluteWeek - 1 : null} label="Semana anterior">
            <ChevronLeft aria-hidden size={24} strokeWidth={2.75} />
          </Step>
          <Step
            to={absoluteWeek < seasonWeeks ? absoluteWeek + 1 : null}
            label="Semana siguiente"
          >
            <ChevronRight aria-hidden size={24} strokeWidth={2.75} />
          </Step>
        </div>
      </header>

      {planned ? (
        <div
          className={cn(
            "animate-unfold flex flex-1 flex-col",
            ended && "mb-(--nav) md:mb-0",
          )}
        >
          {days.map((item) => (
            <Band
              key={item.day.date}
              item={item}
              detail={detailOf(item, lifted)}
              extras={view.extras.filter((x) => x.date === item.day.date)}
              today={today}
            />
          ))}
        </div>
      ) : (
        <div className="column flex-1 pt-7">
          <p className="text-head">Sin días todavía</p>
          <p className="mt-3 text-note text-mut">
            {phase.name} no tiene sesiones en su semana. Elige qué toca cada día.
          </p>
        </div>
      )}

      {/* The plan changes from today on: a week gone by is only read. */}
      {ended ? null : (
        <ActionBar className="pt-1">
          <CtaLink href={`/editor?fase=${phase.key}`}>
            {planned ? "Cambiar la semana" : "Montar la semana"}
          </CtaLink>
        </ActionBar>
      )}
    </Screen>
  );
}
