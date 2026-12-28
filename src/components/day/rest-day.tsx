import { DayExtras, DayNotes } from "@/components/day/day-notes";
import type { DayProps } from "@/components/day/day-screen";
import { ActionBar, CtaLink, Title } from "@/components/ui/kit";
import { formatDayFull } from "@/lib/domain/calendar";

/** Nothing owed. What can be added sits quietly under it. */
export function RestDay(props: DayProps) {
  const { day } = props.item;
  const { today } = props.athlete;
  // Out of season the page previews a plan day; the session is today's.
  const extraOn = props.outOfSeason ? today : day.date;
  return (
    <>
      <div className="column flex-1 pb-4">
        <Title over={formatDayFull(day.date)} under={day.subtitle}>
          Descanso
        </Title>
        <DayNotes {...props} />
        <DayExtras {...props} />
      </div>
      {extraOn <= today ? (
        <ActionBar>
          <CtaLink tone="quiet" className="flex-1" href={`/extra/${extraOn}`}>
            Apuntar una sesión
          </CtaLink>
        </ActionBar>
      ) : null}
    </>
  );
}
