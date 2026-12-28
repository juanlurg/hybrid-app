import type { DayProps } from "@/components/day/day-screen";
import { ActionBar, CtaLink, Title } from "@/components/ui/kit";
import { formatDayFull } from "@/lib/domain/calendar";

export function MobilityDay({ item }: DayProps) {
  return (
    <>
      <div className="column flex-1">
        <Title over={`${formatDayFull(item.day.date)} · 20′`}>Movilidad</Title>
      </div>
      <ActionBar>
        <CtaLink href="/movilidad">Empezar</CtaLink>
      </ActionBar>
    </>
  );
}
