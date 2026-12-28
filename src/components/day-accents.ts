import type { SessionGroup } from "@/lib/domain/plan";

/**
 * The hue of a kind of day as a mark on paper or on the band. A whole field
 * is the class `k-<group>` instead, and its text reads from that.
 */
export function accentFor(group: SessionGroup): string {
  return `var(--hue-${group})`;
}

/** What a kind of day is called when its own title does not say it. */
export const GROUP_LABEL: Record<SessionGroup, string> = {
  strength: "Fuerza",
  run: "Carrera",
  mobility: "Movilidad",
  rest: "Descanso",
};
