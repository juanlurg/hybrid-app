import { SyncStatus } from "@/components/sync-status";
import { Screen, TopBar } from "@/components/ui/kit";
import { requireAthlete } from "@/lib/data/athlete";
import { createClient } from "@/lib/supabase/server";

import { backupAge } from "../labels";
import { DownloadBackup, WipeHistory } from "./backup-actions";

export default async function CopiaPage() {
  const { ctx, userId, today } = await requireAthlete();
  const backup = backupAge(ctx.profile.last_export_at, today);

  // What `clearHistory` would take: this season's sessions.
  const { count } = await (await createClient())
    .from("sessions")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("program_id", ctx.program.id);
  const sessions = count ?? 0;

  return (
    <Screen>
      <TopBar title="Copia de seguridad" href="/tu" />
      <div className="column above-nav pt-7">
        <h2 className="text-head text-balance">{backup.label}</h2>
        <p className="mt-3 text-note text-mut">
          Tus sesiones, series y carreras, tus RM y tus planes, en un archivo.
          No hay otra copia: guárdala fuera del móvil
          {backup.due ? "." : ", cada dos semanas."}
        </p>
        <div className="mt-5 flex">
          <DownloadBackup />
        </div>
        <div className="mt-5 empty:hidden">
          <SyncStatus />
        </div>
        <WipeHistory sessions={sessions} />
      </div>
    </Screen>
  );
}
