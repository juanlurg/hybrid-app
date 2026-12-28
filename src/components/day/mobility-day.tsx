import { loadMobility } from "@/app/(app)/movilidad/load-block";
import { GROUP_LABEL } from "@/components/day-accents";
import { isUnlogged, StateMark } from "@/components/day/day-band";
import { DayMenu } from "@/components/day/day-menu";
import { DayExtras, DayNotes } from "@/components/day/day-notes";
import type { DayProps } from "@/components/day/day-screen";
import { GiantFigure } from "@/components/day/giant-figure";
import { ActionBar, CtaLink, List, Row, Title } from "@/components/ui/kit";
import { formatDayFull, formatDayShort } from "@/lib/domain/calendar";

/**
 * The mobility block of a day: how long, and what it goes through. It is
 * only ever done today, so any other date reads as a preview.
 */
export async function MobilityDay({ athlete, view, item, outOfSeason }: DayProps) {
  const { day } = item;
  const { today } = athlete;
  const now = item.isToday || outOfSeason;
  // Out of season the previewed day is months away; the ticks are today's.
  const { items, completed } = await loadMobility(athlete, now ? today : day.date);
  const state = !outOfSeason
    ? item.state
    : completed.length === 0
      ? "planned"
      : completed.length < items.length
        ? "partial"
        : "done";
  const groups = Map.groupBy(items, (i) => i.groupName);

  return (
    <>
      <div className="column flex-1 pb-4">
        <Title over={formatDayFull(day.date)}>{GROUP_LABEL.mobility}</Title>
        <DayNotes
          athlete={athlete}
          view={view}
          item={item}
          outOfSeason={outOfSeason}
        />

        <div className="@container mt-7 flex items-end justify-between gap-3">
          <GiantFigure value={`${day.estimatedMinutes}′`} reservePx={118} />
          {state === "done" || state === "partial" ? (
            <span className="num flex flex-none items-center gap-1.5 pb-2 text-lead">
              <StateMark state={state} size={26} />
              {state === "done" ? "Hecha" : `${completed.length} de ${items.length}`}
            </span>
          ) : isUnlogged(item, today) && !outOfSeason ? (
            <span className="flex-none pb-2 text-name text-mut">Sin apuntar</span>
          ) : null}
        </div>

        <List className="mt-5">
          {[...groups].map(([name, drills]) => (
            <Row
              key={name}
              title={name}
              sub={drills.map((d) => d.name).join(", ")}
            />
          ))}
        </List>
        <DayExtras athlete={athlete} view={view} item={item} outOfSeason={outOfSeason} />
      </div>

      <ActionBar>
        {day.slot && now ? (
          <DayMenu
            day={{
              phaseId: day.phaseId,
              slotId: day.slot.id,
              scheduledOn: day.date,
              week: day.week,
              dayIndex: day.dayIndex,
              sessionType: day.sessionType,
              title: GROUP_LABEL.mobility,
            }}
            state={state}
            canSkip={false}
            isToday={item.isToday}
            extraOn={today}
            editHref={`/editor?fase=${view.phase.key}`}
          />
        ) : null}
        {now ? (
          <CtaLink
            href="/movilidad"
            tone={state === "done" ? "quiet" : "main"}
            className="flex-1"
          >
            {state === "done"
              ? "Ver los ejercicios"
              : state === "partial"
                ? "Seguir"
                : "Empezar"}
          </CtaLink>
        ) : day.date > today ? (
          <>
            <CtaLink tone="quiet" href={`/editor?fase=${view.phase.key}`}>
              Cambiar
            </CtaLink>
            <p className="flex flex-1 items-center justify-center text-center text-note font-semibold text-mut">
              Se abre el {formatDayShort(day.date)}
            </p>
          </>
        ) : (
          <CtaLink tone="quiet" className="flex-1" href={`/extra/${day.date}`}>
            Apuntar otra cosa
          </CtaLink>
        )}
      </ActionBar>
    </>
  );
}
