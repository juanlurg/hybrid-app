import { NextResponse } from "next/server";

import { loadAthlete } from "@/lib/data/athlete";
import { runsFromWatch } from "@/lib/data/watch-sync";

export const dynamic = "force-dynamic";

/** The runs the watch recorded and the app lacks, for the client to queue. */
export async function GET() {
  const athlete = await loadAthlete();
  if (!athlete) return NextResponse.json({ runs: [] });
  try {
    return NextResponse.json({ runs: await runsFromWatch(athlete) });
  } catch (cause) {
    console.error("[watch] reading runs failed", {
      message: cause instanceof Error ? cause.message : String(cause),
    });
    return NextResponse.json({ runs: [] }, { status: 502 });
  }
}
