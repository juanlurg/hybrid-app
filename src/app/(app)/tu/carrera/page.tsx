import { Screen, TopBar } from "@/components/ui/kit";
import { requireAthlete } from "@/lib/data/athlete";
import { createClient } from "@/lib/supabase/server";

import { Threshold } from "./threshold";
import { WatchLink } from "./watch-link";

export default async function CarreraPage() {
  const { ctx, userId } = await requireAthlete();

  // Never the key itself: the screen only needs to know there is one.
  const { data: watch } = await (await createClient())
    .from("watch_links")
    .select("synced_at, last_error")
    .eq("user_id", userId)
    .maybeSingle();

  return (
    <Screen>
      <TopBar title="Carrera y reloj" href="/tu" />
      <Threshold initial={{ lthr: ctx.profile.lthr }} />
      <WatchLink
        watch={
          watch && {
            syncedOn: watch.synced_at?.slice(0, 10) ?? null,
            error: watch.last_error,
          }
        }
      />
    </Screen>
  );
}
