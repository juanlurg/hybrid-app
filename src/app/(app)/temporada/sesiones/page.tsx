import Link from "next/link";

import { linkClass, Screen, TopBar } from "@/components/ui/kit";
import { requireAthlete } from "@/lib/data/athlete";
import { parseIsoDate } from "@/lib/domain/calendar";
import { createClient } from "@/lib/supabase/server";

import { loadLog, type LogEntry } from "../log";
import { SessionRows } from "../session-rows";
import { LogFilter } from "./filter";

const PAGE = 40;

const monthLabel = (date: string) => {
  const label = parseIsoDate(date).toLocaleDateString("es-ES", {
    month: "long",
    year: "numeric",
  });
  return label[0].toUpperCase() + label.slice(1);
};

/** The whole log, by month. */
export default async function SesionesPage({
  searchParams,
}: {
  searchParams: Promise<{ ver?: string | string[]; n?: string | string[] }>;
}) {
  const { ver, n } = await searchParams;
  const incomplete = ver === "incompletas";
  const limit = Math.min(1000, Math.max(PAGE, Number(n) || PAGE));

  const athlete = await requireAthlete();
  const { entries, total } = await loadLog(await createClient(), athlete, {
    limit,
    incomplete,
  });

  const months = new Map<string, LogEntry[]>();
  for (const e of entries) {
    const key = e.date.slice(0, 7);
    months.set(key, [...(months.get(key) ?? []), e]);
  }

  return (
    <Screen>
      <TopBar title="Sesiones" href="/temporada" />
      <div className="column above-nav pt-5">
        {incomplete || total > 0 ? (
          <LogFilter value={incomplete ? "incompletas" : "todas"} />
        ) : null}
        {entries.length === 0 ? (
          <p className="mt-2 text-note text-mut">
            {incomplete
              ? "Ninguna sesión a medias ni saltada."
              : "Cada sesión que cierres queda aquí, con lo que hiciste."}
          </p>
        ) : null}
        {[...months.values()].map((month) => (
          <section key={month[0].date} className="mt-7">
            <h2 className="text-lead">{monthLabel(month[0].date)}</h2>
            <div className="mt-1">
              <SessionRows entries={month} />
            </div>
          </section>
        ))}
        {total > entries.length ? (
          <Link
            href={`/temporada/sesiones?${incomplete ? "ver=incompletas&" : ""}n=${limit + PAGE}`}
            scroll={false}
            className={linkClass("mt-4")}
          >
            Ver más antiguas
          </Link>
        ) : null}
      </div>
    </Screen>
  );
}
