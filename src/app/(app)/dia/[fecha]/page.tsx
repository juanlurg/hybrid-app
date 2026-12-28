import { redirect } from "next/navigation";

import { DayScreen } from "@/components/day/day-screen";
import { requireAthlete } from "@/lib/data/athlete";
import { placeDate, type IsoDate } from "@/lib/domain/calendar";
import { phaseSpans } from "@/lib/domain/plan";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Any other day of the season, addressed by date. Today lives at "/". */
export default async function DiaPage({
  params,
}: {
  params: Promise<{ fecha: string }>;
}) {
  const { fecha } = await params;
  const { ctx, today } = await requireAthlete();

  if (!ISO_DATE.test(fecha)) redirect("/semana");
  if (fecha === today) redirect("/");

  // placeDate clamps out-of-season dates, so an exact match is the only
  // way to know the URL really points at a day of this program.
  const placement = placeDate(phaseSpans(ctx.phases), fecha as IsoDate);
  if (!placement || placement.date !== fecha) redirect("/semana");

  return <DayScreen date={fecha} />;
}
