import Link from "next/link";

import { linkClass, Screen, TopBar } from "@/components/ui/kit";
import { hasGeminiKey } from "@/lib/ai/gemini";
import { requireAthlete } from "@/lib/data/athlete";
import {
  addDays,
  dayIndexOf,
  startOfWeek,
  type IsoDate,
} from "@/lib/domain/calendar";

import { Brief } from "./brief";
import { PlanPreview } from "./plan-preview";
import { loadPreview } from "./preview";

/**
 * Another season. Without `?plan=` it asks for the brief; with it, it shows
 * the plan that came out — read from the database, so a reload or a second
 * thought days later finds it where it was, still unstarted.
 */
export default async function GenerarPage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string | string[] }>;
}) {
  const { plan } = await searchParams;
  const athlete = await requireAthlete();
  const { today, ctx } = athlete;

  const preview =
    typeof plan === "string" ? await loadPreview(athlete, plan) : null;
  if (preview) {
    return (
      <Screen>
        <TopBar title="Tu próxima temporada" href="/temporada" />
        <PlanPreview preview={preview} currentName={ctx.program.name} />
      </Screen>
    );
  }

  const monday: IsoDate =
    dayIndexOf(today) === 0 ? today : addDays(startOfWeek(today), 7);
  return (
    <Screen>
      <TopBar title="Otra temporada" href="/temporada" />
      {hasGeminiKey() ? (
        <Brief firstMonday={monday} currentName={ctx.program.name} />
      ) : (
        <div className="column above-nav pt-6">
          <p className="text-lead text-balance">
            Ahora mismo no se puede preparar una temporada
          </p>
          <p className="mt-3 text-note text-mut">
            La app no tiene conexión con la IA que la diseña. Tu plan sigue
            igual y puedes cambiar a mano sus días y sus ejercicios.
          </p>
          <Link href="/editor?desde=temporada" className={linkClass("mt-3")}>
            Cambiar la semana
          </Link>
        </div>
      )}
    </Screen>
  );
}
