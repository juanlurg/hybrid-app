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
  const { today } = athlete;
  const thisWeek = outOfSeason || view.days.some((d) => d.isToday);
  const editHref = `/editor?fase=${view.phase.key}`;
  const target = {
    phaseId: day.phaseId,
    slotId: day.slot.id,
    scheduledOn: outOfSeason ? today : day.date,
    week: day.week,
    dayIndex: day.dayIndex,
    sessionType: day.sessionType,
    title: day.title,
  };

  if (session && state === "in_progress") {
    return (
      <ActionBar>
        <CtaLink href={`/sesion/${session.id}`}>Seguir sesión</CtaLink>
      </ActionBar>
    );
  }

  const closed = session && (state === "done" || state === "partial") ? session : null;
  if (!thisWeek) {
    return (
      <ActionBar>
        {closed ? (
          // The page already lists what was lifted.
          <CtaLink
            tone="quiet"
            className="flex-1"
            href={`/sesion/${closed.id}?corregir=1`}
          >
            Corregir
          </CtaLink>
        ) : day.date > today ? (
          <>
            <CtaLink tone="quiet" href={editHref}>
              Cambiar
            </CtaLink>
            <p className="flex flex-1 items-center justify-center text-center text-note font-semibold text-mut">
              Se abre el {formatDayShort(view.days[0].day.date)}
            </p>
          </>
        ) : (
          <CtaLink tone="quiet" className="flex-1" href={`/extra/${day.date}`}>
            Apuntar otra cosa
          </CtaLink>
        )}
      </ActionBar>
    );
  }

  return (
    <ActionBar>
      <DayMenu
        day={target}
        state={state}
        canSkip={!outOfSeason && !day.optional}
        isToday={isToday}
        extraOn={outOfSeason ? today : day.date <= today ? day.date : null}
        editHref={editHref}
      />
      {closed ? (
        <CtaLink href={`/sesion/${closed.id}/resumen`}>Ver lo que hiciste</CtaLink>
      ) : (
        <StartSessionButton day={target} existingSessionId={session?.id ?? null}>
          {state === "skipped"
            ? "Entrenar igualmente"
            : isToday || outOfSeason
              ? "Empezar"
              : "Entrenar hoy"}
        </StartSessionButton>
      )}
    </ActionBar>
  );
}
