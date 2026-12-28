import { ChevronDown, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { TONE } from "@/components/ui/legacy-accents";
import {
  Callout,
  Card,
  Footnote,
  LinkBar,
  Row,
  RowStack,
  RuleNote,
  SectionLabel,
  TopBar,
} from "@/components/ui/legacy-kit";
import { requireAthlete } from "@/lib/data/athlete";
import { formatDayShort } from "@/lib/domain/calendar";
import {
  groupOf,
  liftStateFrom,
  phaseEngineConfig,
  resolveExercise,
  type SessionStatus,
} from "@/lib/domain/plan";
import {
  formatMinutes,
  summarise,
  type ExerciseSummary,
} from "@/lib/domain/summary";
import {
  formatTonnage,
  formatWeight,
  regressionLadder,
  retestRm,
  roundToStep,
} from "@/lib/engine";
import { RetestButton } from "@/components/retest-button";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/cn";

/** Left-rule colour per engine event kind — same mapping as Historial. */
const EVENT_TONE: Record<string, string> = {
  fail_hold: TONE.warn,
  fail_penalty: TONE.fail,
  clean_reset: TONE.ok,
  cycle_bump: TONE.ink,
  ai_change: TONE.ink,
};

/** The eyebrow states what the session actually is, not what we hoped. */
const STATUS_EYEBROW: Record<SessionStatus, string> = {
  done: "Sesión completa",
  partial: "Sesión parcial",
  skipped: "Sesión saltada",
  in_progress: "Sesión sin cerrar",
  planned: "Sesión sin empezar",
};

/* Read on the page, not on a dark band: `clay-dim`/`warn`/`fail` rather
   than the stroke and fill greens, which wash out on light. */
const STATUS_TONE: Record<SessionStatus, string> = {
  done: "text-clay-dim",
  partial: "text-warn",
  skipped: "text-fail",
  in_progress: "text-clay",
  planned: "text-faint",
};

/* A KPI tile. Inline rather than `StatGrid`: series is the headline and
   carries a clay figure with a dimmed `/n` suffix, which the grid has no
   slot for. */
function Kpi({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="rounded-xl bg-surface px-4 py-3.5 shadow-raised">
      <div className="num text-[26px] leading-none font-extrabold tracking-[-0.02em]">
        {children}
      </div>
      <div className="mt-1.5 text-[12px] leading-[1.3] font-semibold text-mid">
        {label}
      </div>
    </div>
  );
}

/** One logged set of the básico. Same colouring as the runner's pills. */
function SetPill({ value, missed }: { value: string | null; missed: boolean }) {
  return (
    <div
      className={cn(
        "num flex h-12 min-w-12 items-center justify-center rounded-lg px-2 text-[18px] leading-none font-extrabold",
        value == null
          ? "bg-quiet text-mid"
          : missed
            ? "bg-fail-soft text-fail"
            : "bg-strength text-on-strength",
      )}
    >
      {value ?? "—"}
    </div>
  );
}

export default async function ResumenPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const athlete = await requireAthlete();
  const { ctx, config } = athlete;
  const supabase = await createClient();

  const { data: session } = await supabase
    .from("sessions")
    .select("*")
    .eq("id", id)
    .eq("user_id", athlete.userId)
    .maybeSingle();

  if (!session) notFound();

  const [{ data: setLogs }, { data: events }] = await Promise.all([
    supabase
      .from("set_logs")
      .select("*")
      .eq("session_id", session.id)
      .eq("user_id", athlete.userId)
      .order("position")
      .order("set_index"),
    supabase
      .from("engine_events")
      .select("*")
      .eq("session_id", session.id)
      .eq("user_id", athlete.userId)
      .order("created_at"),
  ]);

  const logs = setLogs ?? [];
  const engineEvents = events ?? [];

  const slot = ctx.slots.find((s) => s.id === session.slot_id) ?? null;
  const title = session.title || slot?.title || "Sesión";
  const group = groupOf(session.session_type);

  const duration = formatMinutes(session.duration_seconds);

  // The engine runs on the week inside the phase, with that phase's config.
  const sessionPhase = ctx.phases.find((p) => p.id === session.phase_id) ?? null;
  const phaseConfig = sessionPhase
    ? phaseEngineConfig(config, sessionPhase)
    : config;

  const liftsByKey = new Map(
    ctx.lifts.map((l) => [l.key, liftStateFrom(l)] as const),
  );
  const slotExercises = ctx.exercises
    .filter((e) => e.slot_id === session.slot_id)
    .sort((a, b) => a.position - b.position);
  const planned = slotExercises.map((e) =>
    resolveExercise(e, session.week, phaseConfig, liftsByKey, ctx.exerciseSlugs),
  );
  const plannedSets = planned.reduce((acc, e) => acc + e.sets, 0);

  /* What was actually logged, exercise by exercise. */
  const logsFor = (exerciseId: string) =>
    logs.filter((l) => l.program_exercise_id === exerciseId);

  const summaries: ExerciseSummary[] = planned.map((ex) =>
    summarise(
      ex.id,
      ex.name,
      ex.isPrimary,
      ex.sets,
      ex.loadMode,
      logsFor(ex.id),
    ),
  );

  // Sets logged against an exercise that is no longer in the plan still count.
  const offPlan = logs.filter(
    (l) => !planned.some((p) => p.id === l.program_exercise_id),
  );
  for (const name of new Set(offPlan.map((l) => l.exercise_name))) {
    summaries.push(
      summarise(
        `off-plan:${name}`,
        name,
        false,
        null,
        null,
        offPlan.filter((l) => l.exercise_name === name),
      ),
    );
  }

  /* Each básico gets a pill per prescribed set; everything else folds
     behind the "accesorios" line. */
  const accessories = summaries.filter((s) => !s.isPrimary);
  const basics = planned
    .filter((p) => p.isPrimary)
    .map((ex) => {
      const exLogs = logsFor(ex.id);
      return {
        ex,
        logs: exLogs,
        summary: summaries.find((s) => s.key === ex.id)!,
        sets: Array.from(
          { length: Math.max(ex.sets, exLogs.length) },
          (_, i) => {
            const log = exLogs.find((l) => l.set_index === i) ?? null;
            const value = log ? (log.reps ?? log.seconds) : null;
            return {
              key: log?.id ?? `pending:${i}`,
              label:
                value == null
                  ? null
                  : log?.reps == null
                    ? `${value}″`
                    : String(value),
              missed: log?.missed_range ?? false,
            };
          },
        ),
      };
    });

  const missed = logs
    .filter((l) => l.missed_range)
    .map((l) => {
      const ex = planned.find((p) => p.id === l.program_exercise_id) ?? null;
      return {
        id: l.id,
        name: l.exercise_name,
        setNumber: l.set_index + 1,
        reps: l.reps,
        repMin: ex?.repMin ?? null,
        isPrimary: ex?.isPrimary ?? false,
        weightLabel:
          l.weight_kg == null
            ? null
            : `${formatWeight(Number(l.weight_kg))} kg`,
      };
    });

  /* The engine's word on the next session of this same slot. The number is
     read off ResolvedExercise — no load is ever computed in a screen.
     Week+1 only exists INSIDE the phase: at the boundary the next phase
     has its own slots and progression, and extrapolating here announced
     weights the engine would never prescribe. */
  const inPhase = sessionPhase == null || session.week + 1 <= sessionPhase.weeks;
  const nexts = inPhase
    ? slotExercises
        .filter((e) => e.is_primary)
        .map((row) =>
          resolveExercise(
            row,
            session.week + 1,
            phaseConfig,
            liftsByKey,
            ctx.exerciseSlugs,
          ),
        )
        .filter((n) => n.breakdown != null)
        .map((n) => {
          const lift = ctx.lifts.find((l) => l.key === n.liftKey) ?? null;
          return {
            ...n,
            penaltyPct: lift
              ? Math.round(
                  regressionLadder(config.regressionRule)[
                    Math.min(lift.fail_count ?? 0, 2)
                  ] * 100,
                )
              : 0,
          };
        })
    : [];
  const nextPhase =
    !inPhase && sessionPhase
      ? (ctx.phases.find((p) => p.position === sessionPhase.position + 1) ??
        null)
      : null;

  /* A re-test week: the RM that comes out of each basic's sets, for the
     athlete to take or leave. Only sets with a noted reserve count. */
  const isRetest = sessionPhase?.retest_week === session.week;
  const { data: retestsTaken } =
    isRetest && basics.length > 0
      ? await supabase
          .from("measurements")
          .select("value, payload")
          .eq("user_id", athlete.userId)
          .eq("kind", "rm_estimate")
          .contains("payload", { session_id: session.id })
      : { data: null };
  const retests = isRetest
    ? basics.flatMap((b) => {
        const lift = ctx.lifts.find((l) => l.key === b.ex.liftKey);
        if (!lift) return [];
        const rm = retestRm(
          b.logs.map((l) => ({
            weightKg: l.weight_kg == null ? null : Number(l.weight_kg),
            reps: l.reps,
            rir: l.rir == null ? null : Number(l.rir),
          })),
        );
        return [
          {
            lift,
            rm,
            rmKg: rm ? roundToStep(rm.e1rmKg, config.roundingKg) : null,
            taken:
              (retestsTaken ?? []).find(
                (m) =>
                  (m.payload as { lift_id?: unknown } | null)?.lift_id ===
                  lift.id,
              ) ?? null,
          },
        ];
      })
    : [];

  const reverted = engineEvents.filter((e) => e.reverted_at);
  const standing = engineEvents.length - reverted.length;
  // A standing change is only bad news when it is a failure; a bumped
  // accessory is the engine rewarding the session.
  const standingFailure = engineEvents.some(
    (e) => !e.reverted_at && e.kind.startsWith("fail_"),
  );
  const [tonnageValue, tonnageUnit] = formatTonnage(
    Number(session.tonnage_kg),
  ).split(" ");

  /* RIR is optional per set, so the fourth tile falls back to what the
     engine did when nobody logged one. */
  const rirLogs = logs.filter((l) => l.rir != null);
  const avgRir =
    rirLogs.length > 0
      ? formatWeight(
          Math.round(
            (rirLogs.reduce((acc, l) => acc + Number(l.rir), 0) /
              rirLogs.length) *
              10,
          ) / 10,
        )
      : null;

  const clean =
    session.status === "done" && logs.length > 0 && missed.length === 0;
  const verdict =
    logs.length === 0
      ? "Sin series registradas"
      : missed.length > 0
        ? missed.length === 1
          ? "Una serie por debajo del rango"
          : `${missed.length} series por debajo del rango`
        : plannedSets > 0 && logs.length < plannedSets
          ? "Series de menos, todas en rango"
          : "Todo dentro del rango";
  const engineLine =
    standing === 0
      ? "ningún peso cambia"
      : standing === 1
        ? "1 peso cambia"
        : `${standing} pesos cambian`;

  const accessoryList =
    accessories.length > 0 ? (
      <div className="mt-1 divide-y divide-line border-t border-line">
        {accessories.map((s) => (
          <div key={s.key} className="flex items-center gap-3 py-[11px]">
            <div className="min-w-0 flex-1">
              <div
                className={cn(
                  "truncate text-[14px] leading-[1.25] font-bold",
                  s.doneSets === 0 && "text-faint",
                )}
              >
                {s.name}
              </div>
              <div
                className={cn(
                  "mt-0.5 truncate text-[12.5px] leading-[1.35] font-medium",
                  s.doneSets === 0 ? "text-faint" : "text-mid",
                )}
              >
                {s.doneSets === 0 ? (
                  "sin registrar"
                ) : (
                  <>
                    <span className="num">{s.repsLabel}</span> reps
                  </>
                )}
              </div>
            </div>
            <div className="flex-none text-right">
              <div
                className={cn(
                  "num text-[14px] leading-none font-bold",
                  s.doneSets === 0 && "text-faint",
                )}
              >
                {s.weightLabel}
              </div>
              <div
                className={cn(
                  "mt-1.5 text-[12px] leading-none font-semibold",
                  s.missedSets > 0 ? "text-fail" : "text-mid",
                )}
              >
                <span className="num">
                  {s.doneSets}
                  {s.plannedSets == null ? "" : `/${s.plannedSets}`}
                </span>{" "}
                series
              </div>
            </div>
          </div>
        ))}
      </div>
    ) : null;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <TopBar
        title={`${title} · ${formatDayShort(session.scheduled_on)}`}
        href="/"
      />

      <div className="flex min-h-0 flex-1 flex-col overflow-auto">
        <div className="px-5 pt-3">
          <div
            className={cn(
              "text-[11px] leading-none font-bold tracking-[0.13em] uppercase",
              STATUS_TONE[session.status],
            )}
          >
            {clean ? "Sesión limpia" : STATUS_EYEBROW[session.status]}
          </div>
          <h1 className="mt-2 text-[28px] leading-[1.15] font-extrabold tracking-[-0.02em] text-pretty">
            {verdict}
          </h1>
          <p className="mt-1.5 text-[14px] leading-[1.45] font-medium text-body">
            <span className="num">{logs.length}</span>
            {plannedSets > 0 ? (
              <>
                {" de "}
                <span className="num">{plannedSets}</span>
              </>
            ) : null}{" "}
            series · {engineLine}
          </p>

          <div className="mt-4 grid grid-cols-2 gap-2">
            <Kpi label="Series">
              <span className="text-clay">{logs.length}</span>
              {plannedSets > 0 ? (
                <span className="text-[14px] text-clay-dim">
                  /{plannedSets}
                </span>
              ) : null}
            </Kpi>
            <Kpi label="Tonelaje">
              {tonnageValue} <span className="text-[14px]">{tonnageUnit}</span>
            </Kpi>
            <Kpi label="Duración">{duration ?? "—"}</Kpi>
            {avgRir ? (
              <Kpi label="RIR medio">{avgRir}</Kpi>
            ) : (
              <Kpi label="Pesos que cambian">
                <span className={standingFailure ? "text-warn" : undefined}>
                  {standing}
                </span>
              </Kpi>
            )}
          </div>
        </div>

        {session.notes ? (
          <p className="mx-5 mt-3.5 rounded-r-sm border-l-[4px] border-hairline py-1 pl-3 text-[12px] leading-[1.5] text-mid">
            {session.notes}
          </p>
        ) : null}

        {basics.length > 0 ? (
          <div className="mt-3.5 px-5">
            <Card className="px-4 py-4">
              {basics.map((b, i) => (
                <div key={b.ex.id} className={i > 0 ? "mt-4" : undefined}>
                  <div className="flex items-baseline gap-3">
                    <span className="min-w-0 flex-1 text-[15px] leading-[1.25] font-bold">
                      {b.summary.name}
                    </span>
                    <span className="num flex-none text-[15px] leading-none font-bold">
                      {b.summary.weightLabel}
                    </span>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2">
                    {b.sets.map((s) => (
                      <SetPill key={s.key} value={s.label} missed={s.missed} />
                    ))}
                  </div>
                </div>
              ))}

              {accessoryList ? (
                <details className="group mt-4 -mb-2">
                  <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 border-t border-line text-[14px] leading-none font-bold [&::-webkit-details-marker]:hidden">
                    <span className="flex-1">Accesorios</span>
                    <span className="num text-[12.5px] font-semibold text-mid">
                      {accessories.length}
                    </span>
                    <ChevronDown
                      aria-hidden
                      size={18}
                      className="flex-none text-faint transition-transform group-open:rotate-180"
                    />
                  </summary>
                  {accessoryList}
                </details>
              ) : null}
            </Card>
          </div>
        ) : accessoryList ? (
          <div className="mt-3.5 px-5">
            <Card className="px-4 py-4">
              <div className="text-[11px] leading-none font-bold tracking-[0.13em] text-mid uppercase">
                Registrado
              </div>
              {accessoryList}
            </Card>
          </div>
        ) : group === "strength" ? (
          <div className="mt-3.5 px-5">
            <Card className="px-4 py-4">
              <div className="text-[13px] leading-[1.2] font-semibold">
                Nada registrado
              </div>
              <p className="mt-1.5 text-[12.5px] leading-[1.5] text-mid">
                Esta sesión no tiene series guardadas y el bloque ya no tiene
                ejercicios asignados.
              </p>
            </Card>
          </div>
        ) : null}

        {missed.length > 0 ? (
          <>
            <SectionLabel right={`${missed.length} de ${logs.length}`}>
              Series fuera de rango
            </SectionLabel>
            <RowStack className="mt-2.5">
              {missed.map((m) => (
                <Row key={m.id} className="flex items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[14px] leading-[1.25] font-bold">
                      {m.name}
                    </div>
                    <div className="mt-0.5 truncate text-[12.5px] leading-[1.35] font-medium text-mid">
                      serie <span className="num">{m.setNumber}</span>
                      {m.weightLabel ? (
                        <>
                          {" · "}
                          <span className="num">{m.weightLabel}</span>
                        </>
                      ) : null}
                      {m.isPrimary ? " · básico" : " · accesorio"}
                    </div>
                  </div>
                  <div className="flex-none text-right">
                    <div className="text-[14px] leading-none font-bold text-fail">
                      <span className="num">{m.reps ?? "—"}</span> reps
                    </div>
                    <div className="mt-1.5 text-[12px] leading-none font-semibold text-mid">
                      mínimo <span className="num">{m.repMin ?? "—"}</span>
                    </div>
                  </div>
                </Row>
              ))}
            </RowStack>
            <Footnote>
              Solo los básicos mueven el motor. Los accesorios fuera de
              rango quedan registrados y nada más.
            </Footnote>
          </>
        ) : null}

        {retests.map((r) => (
          <div key={r.lift.id} className="mt-3.5 px-5">
            <Card className="px-4 py-4">
              <div className="text-[11px] leading-none font-bold tracking-[0.13em] text-clay uppercase">
                Re-test de RM · {r.lift.name}
              </div>
              {r.taken ? (
                <p className="mt-2 text-[13px] leading-[1.5] text-mid">
                  Ya está registrado:{" "}
                  <span className="num font-bold text-ink">
                    {formatWeight(Number(r.taken.value))} kg
                  </span>
                  .
                </p>
              ) : r.rm && r.rmKg != null ? (
                <>
                  <p className="mt-2 text-[13px] leading-[1.5] text-mid">
                    <span className="num">
                      {formatWeight(r.rm.weightKg)} kg × {r.rm.reps}
                    </span>{" "}
                    con <span className="num">{r.rm.rir}</span> en reserva
                    dan una RM de{" "}
                    <span className="num font-bold text-ink">
                      {formatWeight(r.rmKg)} kg
                    </span>
                    . La que usa el motor hoy:{" "}
                    <span className="num">
                      {formatWeight(Number(r.lift.e1rm_kg))} kg
                    </span>
                    .
                  </p>
                  <RetestButton
                    liftId={r.lift.id}
                    liftName={r.lift.name}
                    rmKg={r.rmKg}
                    takenOn={athlete.today}
                    sessionId={session.id}
                    syncs={ctx.profile.sync_rm_after_retest}
                  />
                </>
              ) : (
                <p className="mt-2 text-[13px] leading-[1.5] text-mid">
                  Ninguna serie del básico tiene apuntado cuántas te quedaban,
                  y sin eso no hay RM que calcular. Corrige la sesión y anota
                  el RIR de la serie de test.
                </p>
              )}
            </Card>
          </div>
        ))}

        <div className="mt-3.5 px-5">
          <Card className="px-4 py-4">
            <div className="flex items-baseline gap-2">
              <span className="text-[11px] leading-none font-bold tracking-[0.13em] text-clay uppercase">
                Qué cambia
              </span>
              {reverted.length > 0 ? (
                <span className="ml-auto text-[12px] leading-none text-mid">
                  {reverted.length}{" "}
                  {reverted.length === 1 ? "deshecho" : "deshechos"}
                </span>
              ) : null}
            </div>

            {engineEvents.length === 0 ? (
              <p className="mt-2 text-[12.5px] leading-[1.55] text-mid">
                {logs.length === 0
                  ? "Esta sesión se cerró sin ninguna serie registrada, así que ni la RM ni los pesos han cambiado."
                  : "Ninguna serie de un básico cayó por debajo del rango, así que los pesos siguen el plan."}
              </p>
            ) : (
              <div className="mt-3 flex flex-col gap-3">
                {engineEvents.map((event) => (
                  <RuleNote
                    key={event.id}
                    tone={
                      event.reverted_at
                        ? TONE.line
                        : (EVENT_TONE[event.kind] ?? TONE.ink)
                    }
                    title={event.title}
                  >
                    {event.detail}
                    {event.reverted_at ? (
                      <span className="mt-1.5 block text-[12px] leading-none font-semibold text-faint">
                        Deshecho — el motor volvió atrás
                      </span>
                    ) : null}
                  </RuleNote>
                ))}
              </div>
            )}
          </Card>
        </div>

        {nexts.length > 0 ? (
          <div className="mx-5 mt-3.5">
            <Callout
              eyebrow="La próxima vez"
              eyebrowTone={
                nexts.some((n) => n.breakdown!.isHeld)
                  ? "text-warn-panel"
                  : "text-ok-panel"
              }
            >
              {nexts.map((next, i) => (
                <span key={next.id} className={i > 0 ? "mt-2 block" : "block"}>
                  {next.breakdown!.isHeld ? (
                    <>
                      Se repite <span className="num">{next.weightLabel}</span>{" "}
                      en {next.name.toLowerCase()}, {next.schemeLabel}.{" "}
                      {next.penaltyPct > 0 ? (
                        <>
                          Otro fallo y la RM estimada baja un{" "}
                          <span className="num">{next.penaltyPct}</span> %.
                        </>
                      ) : (
                        "Otro fallo y el peso se queda congelado otra vez."
                      )}
                    </>
                  ) : (
                    <>
                      {next.name}: {next.schemeLabel} a{" "}
                      <span className="num">{next.weightLabel}</span>, el{" "}
                      <span className="num">
                        {Math.round(next.breakdown!.waveFactor * 100)}
                      </span>{" "}
                      % de una RM estimada de{" "}
                      <span className="num">
                        {formatWeight(next.breakdown!.e1rmKg)}
                      </span>{" "}
                      kg.
                      {next.breakdown!.isDeload ? " Es semana de descarga." : ""}
                    </>
                  )}
                </span>
              ))}
            </Callout>
          </div>
        ) : null}

        {!inPhase && sessionPhase ? (
          <div className="mx-5 mt-3.5">
            <Callout eyebrow="La próxima vez" eyebrowTone="text-ok-panel">
              {nextPhase ? (
                <>
                  Última semana de {sessionPhase.name.toLowerCase()}. La semana
                  que viene empieza {nextPhase.name.toLowerCase()} y los pesos
                  se recalculan con su progresión.
                </>
              ) : (
                <>Última semana del plan.</>
              )}
            </Callout>
          </div>
        ) : null}

        {/* Runs have had «editar datos» all along; strength catches up.
            The runner reopens on the same idempotent ops and the finish
            re-grades the session. */}
        <Link
          href={`/sesion/${session.id}?corregir=1`}
          className="mt-2 flex min-h-11 flex-none items-center gap-2.5 px-6"
        >
          <span className="flex-1 text-[13px] leading-[1.4] font-medium text-mid">
            Corregir la sesión · series, pesos, reps
          </span>
          <ChevronRight aria-hidden size={16} className="flex-none text-faint" />
        </Link>

        <div className="min-h-5 flex-1" />
      </div>

      {/* Nothing here competes with the numbers: the kit's bar has no
          white tone, so the neutral skin is overridden on the anchor. */}
      <LinkBar
        href="/"
        tone="ink"
        className="[&>a]:bg-surface [&>a]:text-ink [&>a]:shadow-raised"
      >
        Volver a hoy
      </LinkBar>
    </div>
  );
}
