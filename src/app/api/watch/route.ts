import { NextResponse } from "next/server";

import { syncWatch } from "@/lib/data/watch-sync";
import { createAdminClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * Rolls every linked athlete's watch forward a day. Plan edits sync on
 * their own; this is what brings the run a week from now into view, and
 * what picks up a new LTHR.
 * Driven by the vercel.json cron, guarded like `/api/keepalive`.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  const { data, error } = await createAdminClient()
    .from("watch_links")
    .select("user_id");
  if (error) {
    console.error("[watch] query failed", { message: error.message });
    return NextResponse.json({ ok: false }, { status: 500 });
  }
  await Promise.all(data.map((l) => syncWatch(l.user_id)));
  return NextResponse.json({ ok: true });
}
