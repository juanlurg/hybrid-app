import { cn } from "@/lib/cn";
import type { SessionGroup } from "@/lib/domain/plan";

import type { MarkState } from "./season";

/**
 * One session as a mark: the kind of day is the hue, how it went is the
 * shape — solid, half, outline.
 */
export function Mark({
  group,
  state,
  className,
}: {
  group: SessionGroup;
  state: Exclude<MarkState, "ahead">;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn("relative block overflow-hidden rounded-[3px]", className)}
      style={{ color: `var(--hue-${group})` }}
    >
      <span
        className={cn(
          "absolute inset-0 rounded-[3px]",
          state === "done"
            ? "bg-current"
            : "inset-ring-[1.5px] inset-ring-current",
        )}
      />
      {state === "partial" ? (
        <span className="absolute inset-x-0 bottom-0 h-1/2 bg-current" />
      ) : null}
    </span>
  );
}
