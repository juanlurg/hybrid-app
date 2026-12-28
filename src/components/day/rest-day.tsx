import { DayNotes } from "@/components/day/day-notes";
import type { DayProps } from "@/components/day/day-screen";
import { ActionBar, CtaLink, Title } from "@/components/ui/kit";
import { formatDayFull } from "@/lib/domain/calendar";

/** Nothing owed. What can be added sits quietly under it. */
export function RestDay({ athlete, view, item, outOfSeason }: DayProps) {
  const { day } = item;
  const extras = view.extras.filter((x) => x.date === day.date);
  return (
    <>
      <div className="column flex-1">
        <Title over={formatDayFull(day.date)} under={day.subtitle}>
          Descanso
        </Title>
        <DayNotes athlete={athlete} view={view} item={item} outOfSeason={outOfSeason} />
        {extras.map((x) => (
          <p key={x.id} className="mt-4 text-name">
            {x.title}
          </p>
        ))}
      </div>
      {day.date <= athlete.today ? (
        <ActionBar>
          <CtaLink tone="quiet" className="flex-1" href={`/extra/${day.date}`}>
            Añadir sesión
          </CtaLink>
        </ActionBar>
      ) : null}
    </>
  );
}
