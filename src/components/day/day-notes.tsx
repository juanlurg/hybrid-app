import Link from "next/link";

import { dayHref } from "@/components/day/day-band";
import type { DayProps } from "@/components/day/day-screen";
import { Note, linkClass } from "@/components/ui/kit";
import type { WeekDay } from "@/lib/data/week";
import { DAY_LABELS, formatDayShort, type IsoDate } from "@/lib/domain/calendar";
import { priorityRank } from "@/lib/domain/plan";

/** An LTHR test is a prescription in the plan, never a fixed week. */
function isTest({ day }: WeekDay): boolean {
  return (
    day.sessionType === "run_test" ||
    day.runBlocks.some((b) => b.title === "Test de umbral") ||
    /lthr/i.test(day.prescription)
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
        Esto es su primer día. Lo que entrenes antes queda en tu historial y
        no marca ningún día del plan.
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
        {open
          ? "Puedes recuperarla hasta el domingo."
          : "La semana ya pasó: no se recupera."}
      </Note>
    );
  }
  if (state !== "planned" && state !== "in_progress") return null;

  if (day.isRetest) {
    return (
      <Note className="mt-5" title="Semana de re-test de RM">
        En la última serie del básico sube el peso hasta que te quede 1 rep en
        reserva. De ahí sale tu RM nueva.
      </Note>
    );
  }
  if (day.isDeload) {
    return (
      <Note className="mt-5" title="Semana de descarga">
        Menos series y menos peso, a propósito.
      </Note>
    );
  }

  // The plan's own order for a broken week decides what to recover: only
  // suggest a missed day when it outranks what today already holds.
  if (isToday && view.phase.priority) {
    const rank = (d: WeekDay) => priorityRank(view.phase.priority, d.day);
    const recover = view.days
      .filter((d) => d.state === "missed")
      .sort((a, b) => rank(a) - rank(b))[0];
    const trains = day.group === "strength" || day.group === "run";
    if (recover && (!trains || day.optional || rank(recover) < rank(item))) {
      return (
        <Note
          className="mt-5"
          title={`Te falta ${recover.day.title}`}
          action={
            <Link href={dayHref(recover.day.date, today)} className={linkClass()}>
              Verla
            </Link>
          }
        >
          Es del {DAY_LABELS[recover.day.dayIndex].toLowerCase()} y va antes que
          el resto.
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
        title={`El ${DAY_LABELS[test.day.dayIndex].toLowerCase()} hay test de umbral`}
      >
        De él salen tus zonas de pulso. Llega con descanso.
      </Note>
    );
  }
  return null;
}
