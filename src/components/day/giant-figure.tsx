import { fitFontSize } from "@/components/ui/kit";

/** The answer of a screen, as large as its line allows. */
export function GiantFigure({
  value,
  unit,
  maxPx = 134,
  reservePx = 0,
}: {
  value: string;
  unit?: string;
  maxPx?: number;
  /** What shares the line: the unit, a state at the right. */
  reservePx?: number;
}) {
  return (
    <span
      className="num block leading-[0.86] font-extrabold tracking-[-0.055em] whitespace-nowrap text-fig"
      style={fitFontSize(value, maxPx, reservePx)}
    >
      {value}
      {unit ? (
        <span className="ml-[0.14em] text-[0.36em] font-bold tracking-[-0.02em]">
          {unit}
        </span>
      ) : null}
    </span>
  );
}
