import { notFound } from "next/navigation";

import { DayBand } from "@/components/day/day-band";
import { MobilityDay } from "@/components/day/mobility-day";
import { RestDay } from "@/components/day/rest-day";
import { RunDay } from "@/components/day/run-day";
import { StrengthDay } from "@/components/day/strength-day";
import { SyncStatus } from "@/components/sync-status";
import { Screen, TopBar } from "@/components/ui/kit";
import { requireAthlete, type LoadedAthlete } from "@/lib/data/athlete";
import { loadWeek, type WeekDay, type WeekView } from "@/lib/data/week";
import { placeDate, type IsoDate } from "@/lib/domain/calendar";
import { phaseSpans } from "@/lib/domain/plan";

export interface DayProps {
  athlete: LoadedAthlete;
  view: WeekView;
  item: WeekDay;
  /**
   * Today falls outside the season, so this is a preview of its first or
   * last day: strength trained now files under the REAL date and the plan
   * day stays unmarked — pre-season work is history, not plan.
   */
  outOfSeason: boolean;
}

/**
 * A day of the plan, the same wherever it is opened: "/" is this for today,
 * "/dia/[fecha]" for any other. Future and past alike can be read; only the
 * current week can be trained.
 */
export async function DayScreen({ date }: { date: IsoDate }) {
  const athlete = await requireAthlete();
  const placement = placeDate(phaseSpans(athlete.ctx.phases), date);
  if (!placement) notFound();
  const view = await loadWeek(athlete, placement.absoluteWeek);
  if (!view) notFound();

  const item = view.days[placement.dayIndex];
  const outOfSeason = placement.date !== date;
  const props: DayProps = { athlete, view, item, outOfSeason };
  const { group } = item.day;

  return (
    <Screen kind={group}>
      {outOfSeason ? (
        <TopBar
          title={date < item.day.date ? "Antes de empezar" : "Plan terminado"}
          right={<SyncStatus />}
        />
      ) : (
        <DayBand view={view} selected={item.day.date} today={athlete.today} />
      )}
      {group === "strength" ? (
        <StrengthDay {...props} />
      ) : group === "run" ? (
        <RunDay {...props} />
      ) : group === "mobility" ? (
        <MobilityDay {...props} />
      ) : (
        <RestDay {...props} />
      )}
    </Screen>
  );
}
