import { cn } from "@/lib/cn";
import { formatWeight } from "@/lib/engine";

/** How tall and wide each disc is drawn; the kg on it does the telling. */
const DISC: Record<string, { height: string; width: number }> = {
  "25": { height: "100%", width: 46 },
  "20": { height: "95%", width: 46 },
  "15": { height: "84%", width: 46 },
  "10": { height: "73%", width: 44 },
  "5": { height: "60%", width: 40 },
  "2.5": { height: "50%", width: 40 },
  "1.25": { height: "42%", width: 42 },
};

/**
 * One end of the bar as it has to be loaded: the collar, the discs from the
 * heaviest in, each with its kg on it, and what is left of the sleeve. No
 * discs draws the empty bar.
 */
export function PlateBar({
  perSide,
  className,
}: {
  perSide: number[];
  /** Its height; the discs are a share of it. */
  className?: string;
}) {
  const crowded = perSide.length > 4;
  return (
    <div
      role="img"
      aria-label={
        perSide.length
          ? `${perSide.map(formatWeight).join(" + ")} por lado`
          : "Solo la barra"
      }
      className={cn("flex min-w-0 items-center", className)}
    >
      <span className="h-3.5 w-3.5 flex-none bg-fig" />
      <span className="h-[42%] w-2 flex-none rounded-[3px] bg-fig" />
      {perSide.map((kg, i) => {
        const disc = DISC[String(kg)] ?? DISC["1.25"];
        return (
          <span
            key={i}
            className={cn(
              "num ml-[3px] flex min-w-6 items-center justify-center rounded-sm bg-fig font-extrabold tracking-[-0.03em] text-field",
              crowded ? "text-[13px]" : kg >= 10 ? "text-[20px]" : "text-[16px]",
            )}
            style={{ height: disc.height, flex: `0 1 ${disc.width}px` }}
          >
            {formatWeight(kg)}
          </span>
        );
      })}
      <span
        className={cn(
          "ml-[3px] h-3.5 flex-none rounded-r-[5px] bg-fig",
          perSide.length ? "w-4" : "w-28",
        )}
      />
    </div>
  );
}
