import type { DayProps } from "@/components/day/day-screen";
import { Title } from "@/components/ui/kit";
import { formatDayFull } from "@/lib/domain/calendar";

export function RunDay({ item }: DayProps) {
  return (
    <div className="column flex-1">
      <Title over={formatDayFull(item.day.date)}>{item.day.title}</Title>
    </div>
  );
}
