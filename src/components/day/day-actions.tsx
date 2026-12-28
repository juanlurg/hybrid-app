import { DayMenu } from "@/components/day/day-menu";
import type { DayProps } from "@/components/day/day-screen";
import { StartSessionButton } from "@/components/session/start-session-button";
import { ActionBar, CtaLink } from "@/components/ui/kit";
import { formatDayShort } from "@/lib/domain/calendar";

/**
 * What a strength day can still do: be trained any day of its week, early
 * or late, be read once it is done, and be changed.
 */
export function DayActions({ athlete, view, item, outOfSeason }: DayProps) {
  const { day, session, state, isToday } = item;
  if (!day.slot) return null;
  const open = outOfSeason || view.days.some((d) => d.isToday);
  const target = {
    phaseId: day.phaseId,
    slotId: day.slot.id,
    scheduledOn: outOfSeason ? athlete.today : day.date,
    week: day.week,
    dayIndex: day.dayIndex,
    sessionType: day.sessionType,
    title: day.title,
  };
  const menu = (
    <DayMenu
      day={target}
      state={state}
      canSkip={open && !outOfSeason && !day.optional}
      isToday={isToday}
      extraOn={day.date <= athlete.today ? day.date : null}
      editHref={`/editor?fase=${view.phase.key}`}
    />
  );

  if (session && (state === "done" || state === "partial")) {
    return (
      <ActionBar>
        {menu}
        <CtaLink href={`/sesion/${session.id}/resumen`}>Ver lo que hiciste</CtaLink>
      </ActionBar>
    );
  }
  if (session && state === "in_progress") {
    return (
      <ActionBar>
        <CtaLink href={`/sesion/${session.id}`}>Seguir sesión</CtaLink>
      </ActionBar>
    );
  }
  if (!open) {
    return (
      <ActionBar>
        {menu}
        {day.date > athlete.today ? (
          <p className="flex flex-1 items-center justify-center text-center text-note font-semibold text-mut">
            Se abre el {formatDayShort(view.days[0].day.date)}
          </p>
        ) : null}
      </ActionBar>
    );
  }
  return (
    <ActionBar>
      {menu}
      <StartSessionButton day={target} existingSessionId={session?.id ?? null}>
        {state === "skipped"
          ? "Entrenar igualmente"
          : isToday || outOfSeason
            ? "Empezar"
            : "Entrenar hoy"}
      </StartSessionButton>
    </ActionBar>
  );
}
