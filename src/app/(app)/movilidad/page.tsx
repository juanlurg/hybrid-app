import { requireAthlete } from "@/lib/data/athlete";

import { loadMobility } from "./load-block";
import { MobilityPlayer } from "./mobility-player";

/**
 * The mobility block, always today's. `?activacion=1` is its first group
 * alone: the five minutes before the bar.
 */
export default async function MovilidadPage({
  searchParams,
}: {
  searchParams: Promise<{ activacion?: string | string[] }>;
}) {
  const { activacion } = await searchParams;
  const athlete = await requireAthlete();
  const { items, completed } = await loadMobility(athlete, athlete.today);
  const { profile } = athlete.ctx;

  return (
    <MobilityPlayer
      items={items}
      initialCompleted={completed}
      activation={activacion != null}
      performedOn={athlete.today}
      sound={profile.rest_sound}
      vibration={profile.rest_vibration}
      keepAwake={profile.keep_screen_awake}
    />
  );
}
