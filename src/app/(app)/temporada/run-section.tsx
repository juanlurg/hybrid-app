import { ChevronRight } from "lucide-react";

import { Figure, List, Row, Section } from "@/components/ui/kit";
import { SheetButton } from "@/components/ui/sheet";
import { cn } from "@/lib/cn";
import { formatDayShort, type IsoDate } from "@/lib/domain/calendar";
import { formatWeight } from "@/lib/engine";

export interface LoggedRun {
  date: IsoDate;
  absoluteWeek: number;
  km: number | null;
  minutes: number;
  driftPct: number | null;
}

/** Under this drift, in %, the pulse holds through a long run. */
const DRIFT_LIMIT = 5;
const WEEKS_SHOWN = 12;

interface WeekVolume {
  absoluteWeek: number;
  startsOn: IsoDate;
  amount: number;
}

const amountLabel = (n: number) => formatWeight(Math.round(n * 10) / 10);

/** Kilometres a week, the last whole one picked out. */
function VolumeBars({
  weeks,
  featured,
  current,
}: {
  weeks: WeekVolume[];
  featured: WeekVolume;
  /** Absolute week of today; null outside the season. */
  current: number | null;
}) {
  const max = Math.max(...weeks.map((w) => w.amount));
  return (
    <span aria-hidden className="mt-5 block">
      <span className="flex h-28 items-end gap-1">
        {weeks.map((w) => (
          <span
            key={w.absoluteWeek}
            className="flex h-full min-w-0 flex-1 flex-col items-center justify-end"
          >
            {w === featured || w.amount === max ? (
              <span className="num mb-1 text-small whitespace-nowrap">
                {amountLabel(w.amount)}
              </span>
            ) : null}
            <span
              className={cn(
                "w-full max-w-9 rounded-t-[4px] bg-fig",
                w === featured ? "" : "opacity-45",
              )}
              style={{
                height: w.amount > 0 ? `${(w.amount / max) * 78}%` : 3,
              }}
            />
          </span>
        ))}
      </span>
      <span className="num mt-1.5 flex justify-between text-small text-mut">
        <span>{formatDayShort(weeks[0].startsOn)}</span>
        <span>
          {weeks[weeks.length - 1].absoluteWeek === current
            ? "esta semana"
            : formatDayShort(weeks[weeks.length - 1].startsOn)}
        </span>
      </span>
    </span>
  );
}

function driftLabel(pct: number): string {
  if (pct <= 0) return "no sube";
  return `sube ${formatWeight(pct)} %`;
}

/** How far the athlete runs: the week, the longest run, the pulse in it. */
export function RunSection({
  runs,
  weekStarts,
  current,
}: {
  /** Running only, oldest first; bike work is not running volume. */
  runs: LoggedRun[];
  /** The Monday of every week lived. */
  weekStarts: IsoDate[];
  /** Absolute week of today; null outside the season. */
  current: number | null;
}) {
  if (runs.length === 0) {
    return (
      <Section kind="run" title="Más fondo">
        <p className="text-note text-mut">
          Aquí verás los kilómetros de cada semana en cuanto marques tu primera
          carrera.
        </p>
      </Section>
    );
  }

  // Distances are optional: without them the minutes tell the same story,
  // and mixing both would draw a week with no distances as a week off.
  const inKm = runs.filter((r) => r.km != null).length * 2 >= runs.length;
  const unit = inKm ? "km" : "min";
  const amountOf = (r: LoggedRun) => (inKm ? (r.km ?? 0) : r.minutes);
  const weeks: WeekVolume[] = weekStarts
    .map((startsOn, i) => ({
      absoluteWeek: i + 1,
      startsOn,
      amount: runs
        .filter((r) => r.absoluteWeek === i + 1)
        .reduce((n, r) => n + amountOf(r), 0),
    }))
    .slice(-WEEKS_SHOWN);

  // The week being lived is unfinished: the last whole one is the headline.
  const whole = weeks.filter((w) => w.absoluteWeek !== current && w.amount > 0);
  const featured = whole[whole.length - 1] ?? weeks[weeks.length - 1];
  const longest = runs.reduce((a, b) => (amountOf(b) > amountOf(a) ? b : a));
  const drifts = runs
    .filter((r) => r.driftPct != null)
    .slice(-8)
    .reverse();
  const lastDrift = drifts[0];

  return (
    <Section kind="run" title="Más fondo">
      <SheetButton
        aria-label={`${amountLabel(featured.amount)} ${unit}, semana del ${formatDayShort(featured.startsOn)}. Ver todas las semanas`}
        title={inKm ? "Kilómetros por semana" : "Minutos por semana"}
        className="block w-full pt-2 text-left"
        label={
          <>
            <span className="flex items-end gap-3">
              <Figure
                value={amountLabel(featured.amount)}
                className="text-[72px] leading-[0.85] font-extrabold tracking-[-0.05em]"
              />
              <span className="text-name">
                {unit}{" "}
                {featured.absoluteWeek === current
                  ? "esta semana"
                  : featured.absoluteWeek + 1 === current
                    ? "la semana pasada"
                    : `la semana del ${formatDayShort(featured.startsOn)}`}
              </span>
            </span>
            {weeks.length > 1 ? (
              <VolumeBars weeks={weeks} featured={featured} current={current} />
            ) : null}
          </>
        }
      >
        <List>
          {[...weeks].reverse().map((w) => (
            <Row
              key={w.absoluteWeek}
              title={`Semana del ${formatDayShort(w.startsOn)}`}
              value={
                <span className="text-name text-on">
                  {amountLabel(w.amount)} {unit}
                </span>
              }
            />
          ))}
        </List>
      </SheetButton>

      <List className="mt-4 border-t-2 border-line">
        <Row
          title="Tirada más larga"
          sub={formatDayShort(longest.date)}
          href={`/dia/${longest.date}`}
          value={
            <span className="text-name text-fig">
              {amountLabel(amountOf(longest))} {unit}
            </span>
          }
        />
        {lastDrift ? (
          <div>
            <SheetButton
              title="Pulso en tiradas largas"
              className="flex min-h-15 w-full items-center gap-3 py-2.5 text-left"
              label={
                <>
                  <span className="min-w-0 flex-1">
                    <span className="block text-name">
                      Pulso en tiradas largas
                    </span>
                    <span className="mt-0.5 block text-note text-mut">
                      {lastDrift.driftPct! < DRIFT_LIMIT
                        ? "Aguanta hasta el final"
                        : "Se dispara al final"}
                    </span>
                  </span>
                  <span className="num flex-none text-name text-fig">
                    {driftLabel(lastDrift.driftPct!)}
                  </span>
                  <ChevronRight
                    aria-hidden
                    size={20}
                    strokeWidth={2.5}
                    className="-mr-1 flex-none text-mut"
                  />
                </>
              }
            >
              <p className="mt-1 text-note text-mut">
                Lo que sube tu pulso entre la primera y la segunda mitad a un
                mismo ritmo. Por debajo del {DRIFT_LIMIT} %, tu fondo aguanta la
                distancia.
              </p>
              <List className="mt-3">
                {drifts.map((r, i) => (
                  <Row
                    key={i}
                    title={formatDayShort(r.date)}
                    sub={
                      r.km == null
                        ? `${r.minutes}′`
                        : `${formatWeight(r.km)} km`
                    }
                    value={
                      <span className="text-name text-on">
                        {driftLabel(r.driftPct!)}
                      </span>
                    }
                  />
                ))}
              </List>
            </SheetButton>
          </div>
        ) : null}
      </List>
    </Section>
  );
}
