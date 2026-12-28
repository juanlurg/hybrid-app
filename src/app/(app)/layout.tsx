import type { ReactNode } from "react";

import { AppShell } from "@/components/app-shell";
import { SnapshotWriter } from "@/components/session/snapshot-writer";
import { WatchRuns } from "@/components/session/watch-runs";
import { requireAthlete } from "@/lib/data/athlete";
import { daysBetween, formatSeasonRange } from "@/lib/domain/calendar";

/** A backup older than this puts a dot on Tú. */
const BACKUP_DAYS = 14;

export const dynamic = "force-dynamic";

export default async function AppLayout({
  children,
}: {
  children: ReactNode;
}) {
  const athlete = await requireAthlete();
  const { program } = athlete.ctx;
  const season =
    program.starts_on && program.ends_on
      ? formatSeasonRange(program.starts_on, program.ends_on)
      : undefined;

  const lastExport = athlete.ctx.profile.last_export_at;
  const backupDue =
    !lastExport ||
    daysBetween(lastExport.slice(0, 10), athlete.today) > BACKUP_DAYS;

  return (
    <AppShell seasonLabel={season} backupDue={backupDue}>
      <SnapshotWriter
        userId={athlete.userId}
        ctx={athlete.ctx}
        config={athlete.config}
        seasonWeeks={athlete.seasonWeeks}
      />
      <WatchRuns />
      {children}
    </AppShell>
  );
}
