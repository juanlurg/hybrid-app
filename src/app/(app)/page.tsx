import { DayScreen } from "@/components/day/day-screen";
import { requireAthlete } from "@/lib/data/athlete";

export default async function HoyPage() {
  const { today } = await requireAthlete();
  return <DayScreen date={today} />;
}
