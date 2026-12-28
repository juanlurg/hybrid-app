import { Check } from "lucide-react";
import Link from "next/link";

import { dayHref } from "@/components/day/day-band";
import type { DayProps } from "@/components/day/day-screen";
import { Note, Row, linkClass } from "@/components/ui/kit";
import type { WeekDay } from "@/lib/data/week";
import {
  dayIndexOf,
  formatDayFull,
  formatDayShort,
  type IsoDate,
} from "@/lib/domain/calendar";
import { priorityRank } from "@/lib/domain/plan";
import { createClient } from "@/lib/supabase/server";

/** "miércoles" */
function weekday(date: IsoDate): string {
  return formatDayFull(date).split(",")[0].toLowerCase();
}

/** An LTHR test is a prescription in the plan, never a fixed week. */
function isTest({ day }: WeekDay): boolean {
  return (
    day.sessionType === "run_test" ||
    day.runBlocks.some((b) => b.title === "Test de umbral") ||
    /lthr/i.test(day.prescription)
  );
}

/** What was done on this day outside the plan, a line each. */
export async function DayExtras({ athlete, view, item, outOfSeason }: DayProps) {
  let extras = view.extras.filter((x) => x.date === item.day.date);
  // Out of season the page shows a plan day, and the week it loaded is not
  // the one being lived.
  if (outOfSeason) {
    const supabase = await createClient();
    const { data } = await supabase
      .from("sessions")
      .select("id, title, duration_seconds")
      .eq("user_id", athlete.userId)
      .eq("scheduled_on", athlete.today)
      .is("slot_id", null);
    extras = (data ?? []).map((s) => ({
      id: s.id,
      date: athlete.today,
      title: s.title,
      durationSeconds: s.duration_seconds,
      planned: false,
    }));
  }
  if (extras.length === 0) return null;
  return (
    <div className="mt-3">
      {extras.map((x) => (
        <Row
          key={x.id}
          lead={<Check aria-hidden size={20} strokeWidth={3.5} className="flex-none" />}
          title={x.title}
          value={x.durationSeconds ? `${Math.round(x.durationSeconds / 60)}′` : null}
          href={x.planned ? undefined : `/extra/${x.date}?id=${x.id}`}
          className="min-h-12"
        />
      ))}
    </div>
  );
}

/** Before the first session ever: what the screen is, in two sentences. */
async function FirstTime({ athlete }: Pick<DayProps, "athlete">) {
  const supabase = await createClient();
  const { count } = await supabase
    .from("sessions")
    .select("id", { count: "exact", head: true })
    .eq("user_id", athlete.userId)
    .in("status", ["in_progress", "done", "partial"]);
  if (count !== 0) return null;
  return (
    <Note className="mt-5" title="Así funciona">
      Cada color es un tipo de día: toca uno arriba para verlo. Los pesos ya
      vienen calculados y tú marcas lo que haces. Son una primera estimación: si
      se quedan cortos o largos, cambia tu RM en Tú.
    </Note>
  );
}

/**
 * The one thing to know before this day, if there is one. Never two: the
 * list below is their order.
 */
export function DayNotes({ athlete, view, item, outOfSeason }: DayProps) {
  const { day, isToday, state } = item;
  const { today, ctx } = athlete;
  const startsOn = ctx.program.starts_on as IsoDate;

  if (outOfSeason) {
    return today < startsOn ? (
      <Note className="mt-5" title={`El plan empieza el ${formatDayShort(startsOn)}`}>
        Esto es su primer día. Lo que entrenes antes va a tu historial, sin
        marcar el plan.
      </Note>
    ) : (
      <Note
        className="mt-5"
        title="El plan ha terminado"
        action={
          <Link href="/temporada" className={linkClass()}>
            Temporada
          </Link>
        }
      >
        Prepara la siguiente cuando quieras.
      </Note>
    );
  }

  if (state === "skipped") {
    return (
      <Note className="mt-5" title="Saltada">
        El plan sigue donde estaba.
      </Note>
    );
  }
  if (state === "missed") {
    const open = view.days.some((d) => d.isToday);
    return (
      <Note className="mt-5" title="Sin hacer">
        {!open
          ? day.group === "run"
            ? "La semana ya pasó. Si la hiciste, márcala."
            : "La semana ya pasó: no se recupera."
          : dayIndexOf(today) === 6
            ? "Hoy es el último día para recuperarla."
            : "Puedes recuperarla hasta el domingo."}
      </Note>
    );
  }
  if (state !== "planned" && state !== "in_progress") return null;

  if (day.isRetest) {
    return (
      <Note className="mt-5" title="Semana de re-test de RM">
        Última serie de cada básico: sube hasta que te quede 1 en reserva y
        anótalo. De ahí sale tu RM nueva.
      </Note>
    );
  }
  if (day.isDeload && day.group === "strength") {
    return (
      <Note className="mt-5" title="Semana de descarga">
        Menos series y menos peso, a propósito.
      </Note>
    );
  }

  // The plan's own order for a broken week decides what to recover: only
  // suggest a missed day, or one left halfway, when it outranks what today already holds.
  if (isToday && view.phase.priority) {
    const rank = (d: WeekDay) => priorityRank(view.phase.priority, d.day);
    const recover = view.days
      .filter(
        (d) =>
          d.state === "missed" || (d.state === "in_progress" && d.day.date < today),
      )
      .sort((a, b) => rank(a) - rank(b))[0];
    const trains = day.group === "strength" || day.group === "run";
    if (recover && (!trains || day.optional || rank(recover) < rank(item))) {
      return (
        <Note
          className="mt-5"
          title={
            recover.state === "missed"
              ? `Te falta ${recover.day.title}`
              : `${recover.day.title} está a medias`
          }
          action={
            <Link href={dayHref(recover.day.date, today)} className={linkClass()}>
              Verla
            </Link>
          }
        >
          Era del {weekday(recover.day.date)}.{" "}
          {trains && !day.optional
            ? "Si hoy solo haces una, que sea esa."
            : "Puedes hacerla hoy."}
        </Note>
      );
    }
  }

  const test = view.days.find(
    (d) => isTest(d) && d.day.date >= today && d.state === "planned",
  );
  if (isToday && test && !test.isToday) {
    return (
      <Note
        className="mt-5"
        title={`El ${weekday(test.day.date)} hay test de umbral`}
      >
        De él salen tus zonas de pulso. Llega con descanso.
      </Note>
    );
  }
  return isToday ? <FirstTime athlete={athlete} /> : null;
}
