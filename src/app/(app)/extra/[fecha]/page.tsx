import { redirect } from "next/navigation";

import { dayHref } from "@/components/day/day-band";
import { List, Row, Screen, TopBar } from "@/components/ui/kit";
import { requireAthlete } from "@/lib/data/athlete";
import { formatDayFull, placeDate, type IsoDate } from "@/lib/domain/calendar";
import { phaseSpans } from "@/lib/domain/plan";
import { createClient } from "@/lib/supabase/server";

import { ExtraForm, type LoggedExtra } from "./extra-form";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * A session outside the plan, by date: 30′ de rodillo on an easy day, a
 * walk, a second run. It is logged after the fact, so only today and
 * days already gone can hold one.
 */
export default async function ExtraPage({
  params,
  searchParams,
}: {
  params: Promise<{ fecha: string }>;
  searchParams: Promise<{ id?: string | string[] }>;
}) {
  const { fecha } = await params;
  const { id } = await searchParams;
  const athlete = await requireAthlete();
  const { ctx, today } = athlete;

  if (!ISO_DATE.test(fecha) || fecha > today) redirect(`/extra/${today}`);
  const date = fecha as IsoDate;

  const supabase = await createClient();
  const { data: rows } = await supabase
    .from("sessions")
    .select(
      "id, session_type, title, run_logs(duration_seconds, distance_km, avg_hr, perceived_effort, notes)",
    )
    .eq("user_id", athlete.userId)
    .eq("scheduled_on", date)
    .is("slot_id", null)
    .order("created_at");

  const logged: LoggedExtra[] = (rows ?? []).map((s) => {
    const log = s.run_logs;
    return {
      id: s.id,
      sessionType: s.session_type === "cross" ? "cross" : "run_easy",
      title: s.title,
      durationMinutes:
        log?.duration_seconds == null
          ? null
          : Math.round(log.duration_seconds / 60),
      distanceKm: log?.distance_km == null ? null : Number(log.distance_km),
      avgHr: log?.avg_hr ?? null,
      perceivedEffort: log?.perceived_effort ?? null,
      notes: log?.notes ?? "",
    };
  });
  const editing = logged.find((l) => l.id === id) ?? null;

  // Back to the day it belongs to, when it is a day of the plan.
  const placement = placeDate(phaseSpans(ctx.phases), date);
  const back = placement?.date === date ? dayHref(date, today) : "/";

  return (
    <Screen>
      <TopBar title={editing ? editing.title : "Fuera del plan"} href={back} />
      {/* Keyed so opening another one resets the form. */}
      <ExtraForm
        key={editing?.id ?? date}
        date={date}
        dateLabel={formatDayFull(date)}
        editing={editing}
        back={back}
      >
        {!editing && logged.length > 0 ? (
          <List className="mt-4 border-y-2 border-line">
            {logged.map((l) => (
              <Row
                key={l.id}
                title={l.title}
                sub="Ya apuntada"
                value={l.durationMinutes == null ? null : `${l.durationMinutes}′`}
                href={`/extra/${date}?id=${l.id}`}
              />
            ))}
          </List>
        ) : null}
      </ExtraForm>
    </Screen>
  );
}
