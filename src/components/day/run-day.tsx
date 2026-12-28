import Link from "next/link";

import { DayMenu } from "@/components/day/day-menu";
import { DayExtras, DayNotes } from "@/components/day/day-notes";
import type { DayProps } from "@/components/day/day-screen";
import { RunLog } from "@/components/day/run-log";
import { CtaLink, Title, linkClass } from "@/components/ui/kit";
import { SheetButton } from "@/components/ui/sheet";
import { cn } from "@/lib/cn";
import type { LoadedAthlete } from "@/lib/data/athlete";
import { formatDayFull, formatDayShort } from "@/lib/domain/calendar";
import type { ResolvedDay } from "@/lib/domain/plan";
import {
  hrZones,
  parseStructure,
  prescriptionMinutes,
  type RunBlock,
  type Zone,
  type ZoneKey,
} from "@/lib/engine/run";
import { createClient } from "@/lib/supabase/server";

/** A block without a zone key falls back on its intensity. */
const TONE_ZONE: Record<RunBlock["tone"], ZoneKey> = {
  easy: "Z2",
  threshold: "Z4",
  hard: "Z5",
};

/** How tall and how solid a zone is drawn: harder is more of the same ink. */
const ZONE_DRAWN: Record<ZoneKey, { height: number; opacity: number }> = {
  Z1: { height: 28, opacity: 0.4 },
  Z2: { height: 52, opacity: 0.5 },
  Z3: { height: 70, opacity: 0.65 },
  Z4: { height: 92, opacity: 0.9 },
  Z5: { height: 112, opacity: 1 },
};

/** Z1 starts at 0 % of LTHR — printing "0–134" would read as a fake floor. */
function bpmRange(z: Zone, above: Zone | undefined): string {
  if (z.hiBpm == null) return `≥ ${z.loBpm}`;
  if (z.fromPct === 0) return `< ${above?.loBpm}`;
  return `${z.loBpm}–${z.hiBpm}`;
}

/** A block as the screen reads it, repetitions apart from what is repeated. */
interface DrawnBlock {
  /** "45′", "6 ×", "13 km". */
  figure: string;
  name: string;
  reps: number;
  /** "3′" between repetitions, when the plan says so. */
  recovery: string | null;
  minutes: number;
  km: number | null;
  zone: ZoneKey;
  zoneLabel: string | null;
  /** The target pulse, when the block has one. */
  bpm: string | null;
  note: string;
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function draw(block: RunBlock, isRun: boolean): DrawnBlock {
  const [work, recovery] = block.duration.split(" + rec ");
  const repeated = block.title.match(/^(\d+) × (.+)$/);
  const km = work.match(/^([\d,]+) km$/);
  const distance = km ? Number(km[1].replace(",", ".")) : null;
  const zone = block.zone.match(/Z[1-5]/)?.[0] as ZoneKey | undefined;
  const title = (repeated ? repeated[2] : block.title)
    // RM here is the pace of the half marathon, not the weight on the bar.
    .replace(/ a RM$/, " a ritmo de media")
    .replace(/ (Z[1-5])$/, " en $1")
    .replace(/^(cuesta|stride) /, "$1s de ");
  return {
    figure: repeated ? `${repeated[1]} ×` : work.replace("~", ""),
    name: capital(isRun ? title : title.replace(/^Rodaje /, "")),
    reps: repeated ? Number(repeated[1]) : 1,
    recovery: recovery ?? null,
    minutes: distance != null ? distance * 5.5 : Math.max(1, prescriptionMinutes(work)),
    km: distance,
    zone: zone ?? TONE_ZONE[block.tone],
    zoneLabel: zone ? block.zone : null,
    bpm: /^[<≥\d]/.test(block.hr) ? block.hr.replace(" ppm", "") : null,
    note: block.note,
  };
}

/** The session as effort over time: wide as its minutes, tall as its zone. */
function EffortProfile({ blocks }: { blocks: DrawnBlock[] }) {
  const bar = (key: string, minutes: number, zone: ZoneKey) => (
    <span
      key={key}
      className="min-w-[3px] rounded-t-sm bg-fig"
      style={{ flex: `${minutes} 1 0`, ...ZONE_DRAWN[zone] }}
    />
  );
  return (
    <div aria-hidden className="mt-7 flex items-end gap-[3px]">
      {blocks.flatMap((b, i) => {
        const rest = b.recovery ? prescriptionMinutes(b.recovery) || 1 : 0;
        return Array.from({ length: b.reps }, (_, r) => [
          bar(`${i}-${r}`, b.minutes / b.reps, b.zone),
          rest > 0 && r < b.reps - 1 ? bar(`${i}-${r}-rec`, rest, "Z1") : null,
        ]);
      })}
    </div>
  );
}

/**
 * Where the zones of this athlete come from. The LTHR test is a prescription
 * in the plan, not a fixed week: the structure says so explicitly; free-text
 * rows fall back to the regex.
 */
function nextTest({ ctx }: LoadedAthlete, day: ResolvedDay): string | null {
  const positionOf = (id: string) => ctx.phases.find((p) => p.id === id)?.position ?? 0;
  const here = positionOf(day.phaseId);
  const [test] = ctx.prescriptions
    .filter((row) => {
      const structure = parseStructure(row.structure);
      return structure
        ? structure.some((b) => b.kind === "test")
        : /lthr/i.test(row.prescription);
    })
    .map((row) => ({ row, position: positionOf(row.phase_id) }))
    .filter(
      ({ row, position }) =>
        position > here || (position === here && row.week >= day.week),
    )
    .sort((a, b) => a.position - b.position || a.row.week - b.row.week);
  if (!test) return null;
  const phase = ctx.phases.find((p) => p.id === test.row.phase_id);
  return `en ${phase?.name}, semana ${test.row.week}`;
}

/** What a tap on a block opens: how it should feel, and the zones. */
function BlockDetails({
  block,
  lthr,
  test,
}: {
  block: DrawnBlock;
  lthr: number | null;
  test: string | null;
}) {
  return (
    <>
      {block.note ? <p className="text-name font-medium">{block.note}</p> : null}
      <h3 className={cn("text-name", block.note && "mt-5")}>Tus zonas</h3>
      {/* Without a test the pulses are made up; how each zone feels is not. */}
      <ul className="mt-1 divide-y-2 divide-line">
        {hrZones(lthr ?? 0).map((z, i, all) => {
          const here = block.zoneLabel?.includes(z.key);
          return (
            <li
              key={z.key}
              className={cn(
                "flex min-h-12 items-center gap-3 py-1.5",
                here ? "font-bold" : "text-mut",
              )}
            >
              <span
                className={cn(
                  "num flex h-8 w-10 flex-none items-center justify-center rounded-sm text-note font-extrabold",
                  here ? "bg-cta text-on-cta" : "bg-well text-on",
                )}
              >
                {z.key}
              </span>
              <span className="min-w-0 flex-1 text-note font-[inherit]">{z.label}</span>
              {lthr == null ? null : (
                <span className="num flex-none text-note font-[inherit] whitespace-nowrap">
                  {bpmRange(z, all[i + 1])}
                </span>
              )}
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-note text-mut">
        {lthr == null
          ? `Los pulsos salen de un test: 30′ a tope en llano, y tu umbral es el pulso medio de los últimos 20′.${
              test ? ` Te toca ${test}.` : ""
            } Hasta entonces, guíate por la sensación.`
          : `Sobre tu pulso umbral, ${lthr}.${test ? ` Próximo test ${test}.` : ""}`}
      </p>
      {lthr == null ? (
        <Link href="/tu/carrera" className={linkClass()}>
          Ya sé mi pulso umbral
        </Link>
      ) : null}
    </>
  );
}

/**
 * A run, or aerobic work that is not running: how long, how hard, and one
 * tap to mark it done. Any day of its week can be; a past one too, late.
 */
export async function RunDay({ athlete, view, item, outOfSeason }: DayProps) {
  const { day, session, state, isToday } = item;
  const { today, ctx } = athlete;
  const { lthr } = ctx.profile;
  if (!day.slot) return null;

  const open = view.days.some((d) => d.isToday);

  // What the athlete actually logged, if anything — no invented figures.
  const supabase = await createClient();
  const log =
    session
      ? (
          await supabase
            .from("run_logs")
            .select(
              "duration_seconds, distance_km, avg_hr, decoupling_pct, perceived_effort, notes",
            )
            .eq("session_id", session.id)
            .maybeSingle()
        ).data
      : null;

  const blocks = day.runBlocks.map((b) => draw(b, day.sessionType !== "cross"));
  // The one line of advice goes with the block most of the time is spent in.
  const main = [...blocks].sort((a, b) => b.minutes - a.minutes)[0];
  // A session written in kilometres is run by them; its minutes are a guess.
  const km = blocks.every((b) => b.km != null)
    ? blocks.reduce((sum, b) => sum + b.km!, 0)
    : 0;
  const planned =
    km > 0
      ? { value: String(Math.round(km * 10) / 10).replace(".", ","), unit: "km" }
      : day.estimatedMinutes > 0
        ? { value: `${day.estimatedMinutes}′` }
        : null;
  const test = nextTest(athlete, day);

  const target = {
    phaseId: day.phaseId,
    slotId: day.slot.id,
    scheduledOn: day.date,
    week: day.week,
    dayIndex: day.dayIndex,
    sessionType: day.sessionType,
    title: day.title,
  };
  const menu = (
    <DayMenu
      day={target}
      state={state}
      canSkip={open && !outOfSeason && !day.optional}
      isToday={isToday}
      extraOn={outOfSeason ? today : day.date <= today ? day.date : null}
      editHref={`/editor?fase=${view.phase.key}`}
    />
  );

  const head = (
    <Title
      over={[
        formatDayFull(day.date),
        km > 0 ? `unos ${day.estimatedMinutes}′` : null,
        day.optional ? "opcional" : null,
      ]
        .filter(Boolean)
        .join(" · ")}
    >
      {day.title}
    </Title>
  );
  const early = day.date > today;
  const note = (
    <DayNotes
      athlete={athlete}
      view={view}
      item={item}
      outOfSeason={outOfSeason}
    />
  );
  const body = (
    <>
      {blocks.length > 0 ? (
        <>
          <EffortProfile blocks={blocks} />
          <div className="mt-3">
            {blocks.map((b, i) => (
              <SheetButton
                key={i}
                title={b.reps > 1 ? `${b.figure} ${b.name}` : b.name}
                className="grid min-h-13 w-full grid-cols-[auto_1fr_auto] items-baseline gap-x-3 py-2 text-left"
                label={
                  <>
                    <span className="num min-w-18 text-lead whitespace-nowrap">
                      {b.figure}
                    </span>
                    <span className="text-name">{b.name}</span>
                    <span className="num text-right text-note font-semibold whitespace-nowrap text-mut">
                      {[b.zoneLabel, lthr == null ? null : b.bpm]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                    {b.recovery || (b === main && b.note) ? (
                      <span className="num col-span-2 col-start-2 text-note text-mut">
                        {[
                          b.recovery ? `${b.recovery} de recuperación.` : null,
                          b === main ? b.note : null,
                        ]
                          .filter(Boolean)
                          .join(" ")}
                      </span>
                    ) : null}
                  </>
                }
              >
                <BlockDetails block={b} lthr={lthr} test={test} />
              </SheetButton>
            ))}
          </div>
        </>
      ) : (
        <p className="mt-5 text-lead">
          {day.prescription ||
            "Esta semana el plan no dice cuánto. Hazla suave, el tiempo de siempre."}
        </p>
      )}
      <DayExtras athlete={athlete} view={view} item={item} outOfSeason={outOfSeason} />
    </>
  );

  return (
    <RunLog
      target={target}
      prescription={day.prescription}
      planned={planned}
      plannedMinutes={day.estimatedMinutes}
      status={session?.status ?? "planned"}
      figures={{
        durationMinutes:
          log?.duration_seconds == null ? null : Math.round(log.duration_seconds / 60),
        distanceKm: log?.distance_km == null ? null : Number(log.distance_km),
        avgHr: log?.avg_hr ?? null,
        decouplingPct: log?.decoupling_pct == null ? null : Number(log.decoupling_pct),
        perceivedEffort: log?.perceived_effort ?? null,
      }}
      notes={log?.notes ?? ""}
      mark={
        outOfSeason || (!open && early)
          ? null
          : {
              label: !open ? "Sí la hice" : early ? "La he hecho hoy" : "Marcar hecha",
              quiet: early,
            }
      }
      instead={
        outOfSeason ? (
          // Outside the season a run marks no plan day: it files as extra.
          <CtaLink href={`/extra/${today}`}>Añadir sesión</CtaLink>
        ) : !open && early ? (
          <p className="flex flex-1 items-center justify-center text-center text-note font-semibold text-mut">
            Se abre el {formatDayShort(view.days[0].day.date)}
          </p>
        ) : null
      }
      menu={menu}
      head={
        // Out of season it is about the plan, not about the run shown.
        outOfSeason ? (
          <>
            {head}
            {note}
          </>
        ) : (
          head
        )
      }
      note={outOfSeason ? null : note}
    >
      {body}
    </RunLog>
  );
}
