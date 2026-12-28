import Link from "next/link";

import {
  Figure,
  linkClass,
  List,
  Row,
  Screen,
  Section,
  TopBar,
} from "@/components/ui/kit";
import { SheetButton } from "@/components/ui/sheet";
import { hasGeminiKey } from "@/lib/ai/gemini";
import { requireAthlete } from "@/lib/data/athlete";
import {
  addDays,
  formatDayShort,
  placeDate,
  type IsoDate,
} from "@/lib/domain/calendar";
import { groupOf, phaseSpans } from "@/lib/domain/plan";
import { createClient } from "@/lib/supabase/server";

import { loadLiftProgress } from "./lifts";
import { loadLog } from "./log";
import { Mark, MarksKey, marksLabel, SeasonChart } from "./marks";
import { PhasesSection } from "./phases";
import { PlanTools } from "./plan-tools";
import { RunSection, type LoggedRun } from "./run-section";
import { adherence, headlineFor, seasonByWeek, sessionKey } from "./season";
import { SessionRows } from "./session-rows";
import { StrengthSection } from "./strength-section";

/** "28 dic – 3 ene" */
const weekRange = (startsOn: IsoDate) =>
  `${formatDayShort(startsOn)} – ${formatDayShort(addDays(startsOn, 6))}`;

/** Temporada: how it is going and what is coming, in one page. */
export default async function TemporadaPage() {
  const athlete = await requireAthlete();
  const { ctx, config, placement, today, userId, seasonWeeks } = athlete;
  const { program, phases } = ctx;
  const spans = phaseSpans(phases);
  const startsOn = spans[0].startsOn;
  // `placement` clamps outside the season, so its date gives it away.
  const current = placement.date === today ? placement.absoluteWeek : null;
  const lived = today < startsOn ? 0 : placement.absoluteWeek;

  const supabase = await createClient();
  const [
    { data: sessionRows },
    { data: runRows },
    { count: proposals },
    { data: programs },
    lifts,
    log,
  ] = await Promise.all([
    supabase
      .from("sessions")
      .select("*")
      .eq("user_id", userId)
      .eq("program_id", program.id)
      .order("scheduled_on"),
    supabase
      .from("run_logs")
      .select("session_id, duration_seconds, distance_km, decoupling_pct")
      .eq("user_id", userId),
    supabase
      .from("ai_proposals")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("program_id", program.id)
      .eq("status", "pending"),
    supabase
      .from("programs")
      .select("id, name, starts_on, ends_on, sessions(count)")
      .eq("user_id", userId)
      .eq("is_template", false)
      .eq("is_active", false)
      .order("created_at", { ascending: false }),
    loadLiftProgress(
      supabase,
      userId,
      ctx.lifts,
      startsOn,
      lived,
      config.cycleWeeks,
    ),
    loadLog(supabase, athlete, { limit: 5 }),
  ]);
  const sessions = sessionRows ?? [];
  const weeks = seasonByWeek(athlete, sessions);
  const livedWeeks = weeks.slice(0, lived);
  const headline = headlineFor(athlete);
  const done = adherence(weeks, today, 28);

  const plannedMinutes = new Map(
    weeks.flatMap((w) =>
      w.marks.map(
        ({ day }) =>
          [sessionKey(day.date, day.slot!.id), day.estimatedMinutes] as const,
      ),
    ),
  );
  const runLogs = new Map(
    (runRows ?? []).map((r) => [r.session_id, r] as const),
  );
  const runs: LoggedRun[] = sessions.flatMap((s) => {
    if (groupOf(s.session_type) !== "run" || s.session_type === "cross")
      return [];
    if (s.status !== "done" && s.status !== "partial") return [];
    const date = s.scheduled_on as IsoDate;
    const placed = placeDate(spans, date);
    // Pre-season running is history, not a week of this plan.
    if (placed?.date !== date) return [];
    const row = runLogs.get(s.id);
    const seconds = s.duration_seconds ?? row?.duration_seconds;
    return [
      {
        date,
        absoluteWeek: placed.absoluteWeek,
        km: row?.distance_km == null ? null : Number(row.distance_km),
        // Marked done without a stopwatch: the plan's own minutes stand in.
        minutes: seconds
          ? Math.round(seconds / 60)
          : (plannedMinutes.get(sessionKey(s.scheduled_on, s.slot_id)) ?? 0),
        driftPct:
          row?.decoupling_pct == null ? null : Number(row.decoupling_pct),
      },
    ];
  });
  const hasRunning = weeks.some((w) =>
    w.marks.some((m) => m.day.group === "run"),
  );

  const chart = (
    <SeasonChart
      weeks={weeks}
      current={current}
      endsOn={program.race_on ?? addDays(startsOn, seasonWeeks * 7 - 1)}
    />
  );
  const spoken = marksLabel(weeks.flatMap((w) => w.marks.map((m) => m.state)));

  return (
    <Screen>
      <TopBar title="Temporada" />

      <Section className="k-ink pt-2">
        <p className="flex items-end gap-4">
          <span
            className={
              headline.figure.length > 2
                ? "text-[min(112px,30vw)] leading-[0.8] font-extrabold tracking-[-0.055em]"
                : "-ml-1 text-[min(160px,41vw)] leading-[0.8] font-extrabold tracking-[-0.055em]"
            }
          >
            {headline.figure}
          </span>
          <span className="min-w-0 text-[22px] leading-[1.1] font-bold text-balance">
            {headline.text}
          </span>
        </p>

        <div className="mt-9">
          {livedWeeks.length > 0 ? (
            <SheetButton
              aria-label={`La temporada, semana a semana: ${spoken}`}
              title="Semana a semana"
              className="block w-full text-left"
              label={chart}
            >
              <List>
                {[...livedWeeks].reverse().map((w) => (
                  <Row
                    key={w.absoluteWeek}
                    title={weekRange(w.startsOn)}
                    sub={
                      <>
                        {w.phase.name}, semana {w.week}
                        <span className="sr-only">
                          : {marksLabel(w.marks.map((m) => m.state))}
                        </span>
                      </>
                    }
                    value={
                      <span className="flex gap-1">
                        {w.marks.map((m) => (
                          <Mark
                            key={m.day.date}
                            group={m.day.group}
                            state={m.state}
                            className="h-6 w-3"
                          />
                        ))}
                      </span>
                    }
                    href={`/semana?semana=${w.absoluteWeek}`}
                  />
                ))}
              </List>
            </SheetButton>
          ) : (
            <div
              role="img"
              aria-label={`La temporada, semana a semana: ${spoken}`}
            >
              {chart}
            </div>
          )}
        </div>
        <MarksKey />

        {done == null ? null : (
          <p className="mt-6 flex items-center gap-3.5 border-t-2 border-line pt-5">
            <Figure value={`${done} %`} />
            <span className="text-name">
              del plan hecho{" "}
              {lived > 4 ? "en las últimas 4 semanas" : "desde que empezaste"}
            </span>
          </p>
        )}
      </Section>

      <PhasesSection
        phases={phases}
        program={program}
        current={current}
        today={today}
      />

      {lifts.length > 0 ? <StrengthSection lifts={lifts} /> : null}
      {hasRunning ? (
        <RunSection
          runs={runs}
          weekStarts={livedWeeks.map((w) => w.startsOn)}
          current={current}
        />
      ) : null}

      <Section title="Las últimas sesiones">
        {log.entries.length > 0 ? (
          <SessionRows entries={log.entries} />
        ) : (
          <p className="text-note text-mut">
            Cada sesión que cierres queda aquí, con lo que hiciste.
          </p>
        )}
        {log.total > log.entries.length ? (
          <Link href="/temporada/sesiones" className={linkClass("mt-2")}>
            Ver todas
          </Link>
        ) : null}
      </Section>

      <Section title="El plan" className="above-nav pt-2">
        <List>
          {proposals ? (
            <Row
              title="Tu entrenador propone cambios"
              sub="Tú decides cuáles se aplican"
              href="/editor?desde=temporada"
            />
          ) : null}
          <Row
            title="Cambiar la semana"
            sub="Mover días y cambiar ejercicios"
            href="/editor?desde=temporada"
          />
          <PlanTools
            programName={program.name}
            spans={spans}
            raceOn={program.race_on}
            today={today}
            plans={(programs ?? []).map((p) => ({
              id: p.id,
              name: p.name,
              startsOn: p.starts_on,
              endsOn: p.ends_on,
              started: (p.sessions[0]?.count ?? 0) > 0,
            }))}
          />
          {hasGeminiKey() ? (
            <Row title="Preparar otra temporada" href="/generar" />
          ) : null}
        </List>
      </Section>
    </Screen>
  );
}
