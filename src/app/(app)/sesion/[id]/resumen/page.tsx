import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import { LocalSessionRunner } from "@/components/session/local-session-runner";
import { RetestButton } from "@/components/retest-button";
import {
  ActionBar,
  CtaLink,
  Figure,
  linkClass,
  Screen,
  Section,
  TopBar,
} from "@/components/ui/kit";
import { cn } from "@/lib/cn";
import { requireAthlete } from "@/lib/data/athlete";
import {
  addDays,
  dateForPhaseDay,
  formatDayFull,
  formatDayShort,
  type IsoDate,
} from "@/lib/domain/calendar";
import {
  groupOf,
  liftStateFrom,
  phaseEngineConfig,
  resolveExercise,
  type LoadMode,
  type ResolvedExercise,
  type SetLogRow,
} from "@/lib/domain/plan";
import {
  formatMinutes,
  nextLoads,
  summarise,
  type NextLoad,
} from "@/lib/domain/summary";
import {
  formatTonnage,
  formatWeight,
  regressionLadder,
  retestRm,
  roundToStep,
} from "@/lib/engine";
import { createClient } from "@/lib/supabase/server";

import { BackButton } from "./back-button";
import { Syncing } from "./syncing";
import { UndoMiss } from "./undo-miss";

/** A figure over the scale: `text-figure`'s own cut at another size. */
const HERO = "leading-none font-extrabold tracking-[-0.04em]";

/** One exercise as it was done: its sets, and what they went on. */
interface Done {
  key: string;
  name: string;
  loadMode: LoadMode | null;
  /** Only on a session cut short: a whole one has nothing missing. */
  plannedSets: number | null;
  /** The least the plan asked for. Null when it is not the plan's to say. */
  repMin: number | null;
  /** What a miss did to the weight, on a session that is already history. */
  outcome: string | null;
  logs: SetLogRow[];
}

function DoneRow({ ex, href }: { ex: Done; href: string | null }) {
  const summary = summarise(ex.key, ex.name, false, null, ex.loadMode, ex.logs);
  const missed = ex.logs.some((l) => l.missed_range);
  const sub = [
    ex.plannedSets != null && ex.logs.length > 0 && ex.logs.length < ex.plannedSets
      ? `${ex.logs.length} de ${ex.plannedSets} series`
      : null,
    missed && ex.repMin != null ? `mínimo ${ex.repMin}` : null,
    ex.outcome,
  ].filter(Boolean);
  const row = (
    <>
      <span className="min-w-32 flex-1">
        <span
          className={cn(
            "block text-[18px] leading-tight font-semibold",
            ex.logs.length === 0 && "text-mut",
          )}
        >
          {ex.name}
        </span>
        {sub.length > 0 ? (
          <span className="num block text-note text-mut">{sub.join(" · ")}</span>
        ) : null}
      </span>
      {ex.logs.length === 0 ? (
        <span className="text-note text-mut">Sin hacer</span>
      ) : (
        <span className="flex flex-none items-center gap-3">
          <span className="num flex gap-1.5 text-note text-mut">
            {ex.logs.map((l) => (
              <span
                key={l.id}
                className={cn(l.missed_range && "font-extrabold text-alert")}
              >
                {l.reps ?? l.seconds ?? "—"}
                {l.reps == null && l.seconds != null ? "″" : ""}
              </span>
            ))}
          </span>
          <span className="num min-w-[74px] text-right text-[18px] font-extrabold whitespace-nowrap">
            {summary.weightLabel}
          </span>
        </span>
      )}
    </>
  );
  const className = "flex min-h-12 flex-wrap items-center justify-end gap-x-3 py-1.5";
  return href ? (
    <Link
      href={href}
      replace
      aria-label={`Corregir ${ex.name}`}
      className={className}
    >
      {row}
    </Link>
  ) : (
    <div className={className}>{row}</div>
  );
}

/** A basic's next weight, large: from what it went on to what it goes on. */
function BasicMove({
  move,
  children,
}: {
  move: NextLoad;
  /** What a miss did and what the next one would, with its undo. */
  children?: ReactNode;
}) {
  const { next, fromKg } = move;
  const moves = fromKg != null && fromKg !== next.weightKg;
  return (
    <div className="py-3.5">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="min-w-0 text-lead">{next.name}</h3>
        <span className="num flex-none text-note text-mut">
          {next.schemeLabel}
          {next.breakdown?.isDeload ? " · descarga" : ""}
        </span>
      </div>
      <p className="mt-1.5 flex items-center gap-2.5">
        {moves ? (
          <>
            <span className="num text-lead text-mut">{formatWeight(fromKg)}</span>
            <ArrowRight role="img" aria-label="pasa a" size={24} strokeWidth={3} />
          </>
        ) : fromKg != null ? (
          <span className="text-lead text-mut">Se repite</span>
        ) : null}
        <Figure value={formatWeight(next.weightKg!)} unit="kg" className={cn(HERO, "text-[56px]")} />
      </p>
      {children}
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
  const { ctx, config, today } = athlete;
  const supabase = await createClient();

  const { data: session } = await supabase
    .from("sessions")
    .select("*")
    .eq("id", id)
    .eq("user_id", athlete.userId)
    .maybeSingle();

  // Closed offline and not uploaded yet: the device has it.
  if (!session) return <LocalSessionRunner sessionId={id} />;
  // Nothing was lifted, so there is nothing to read here but the day.
  if (
    groupOf(session.session_type) !== "strength" ||
    session.status === "planned" ||
    session.status === "skipped"
  ) {
    redirect(session.scheduled_on === today ? "/" : `/dia/${session.scheduled_on}`);
  }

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
  const open = session.status === "in_progress";

  // The engine runs on the week inside the phase, with that phase's config.
  const phase = ctx.phases.find((p) => p.id === session.phase_id) ?? null;
  const phaseConfig = phase ? phaseEngineConfig(config, phase) : config;
  const liftsByKey = new Map(
    ctx.lifts.map((l) => [l.key, liftStateFrom(l)] as const),
  );
  const slotExercises = ctx.exercises
    .filter((e) => e.slot_id === session.slot_id)
    .sort((a, b) => a.position - b.position);
  const planned = slotExercises.map((e) =>
    resolveExercise(e, session.week, phaseConfig, liftsByKey, ctx.exerciseSlugs),
  );
  // A row of the plan can be swapped for another exercise and keep its id: a
  // set belongs to it only while both still go by the same name.
  const isOf = (l: SetLogRow, ex: ResolvedExercise) =>
    l.program_exercise_id === ex.id && l.exercise_name === ex.name;
  const logsFor = (ex: ResolvedExercise) => logs.filter((l) => isOf(l, ex));

  /* ── when it comes round again ─────────────────────────────── */
  // Trained before the season starts, week 1 is still to come. Past the
  // phase's last week there is no week + 1: the next phase has its own
  // sessions and its own progression, and only its basics can be compared.
  const nextWeek =
    phase?.starts_on && session.scheduled_on < phase.starts_on
      ? session.week
      : session.week + 1;
  const inPhase = phase != null && nextWeek <= phase.weeks;
  const nextPhase =
    phase && !inPhase
      ? (ctx.phases.find((p) => p.position === phase.position + 1) ?? null)
      : null;
  const nextDate: IsoDate =
    phase && inPhase
      ? dateForPhaseDay(
          { startsOn: phase.starts_on as IsoDate },
          nextWeek,
          session.day_index,
        )
      : (nextPhase?.starts_on ?? addDays(session.scheduled_on, 7));
  // Once that day has come the plan has moved on, and today's weights say
  // nothing about this session: it is read as history.
  const isPast = phase == null || nextDate <= today;

  const nextOf = (ex: ResolvedExercise): ResolvedExercise | null => {
    if (inPhase) {
      const row = slotExercises.find((e) => e.id === ex.id)!;
      return resolveExercise(row, nextWeek, phaseConfig, liftsByKey, ctx.exerciseSlugs);
    }
    if (!nextPhase || !ex.isPrimary) return null;
    const slotIds = ctx.days
      .filter((d) => d.phase_id === nextPhase.id)
      .sort((a, b) => a.day_index - b.day_index)
      .map((d) => d.slot_id);
    const row = slotIds
      .flatMap((slotId) => ctx.exercises.filter((e) => e.slot_id === slotId))
      .find((e) => e.is_primary && e.lift_key === ex.liftKey);
    return row
      ? resolveExercise(
          row,
          1,
          phaseEngineConfig(config, nextPhase),
          liftsByKey,
          ctx.exerciseSlugs,
        )
      : null;
  };
  /* ── what a miss did, by lift ──────────────────────────────── */
  const fails = (events ?? []).filter(
    (e) => e.kind.startsWith("fail_") && !e.reverted_at,
  );
  const failOf = (liftKey: string | null) => {
    const lift = ctx.lifts.find((l) => l.key === liftKey);
    const event = lift && fails.filter((e) => e.lift_id === lift.id).at(-1);
    if (!event) return null;
    // Rows from before the key existed cannot be told apart, nor undone.
    const source = event.dedup_key?.match(/:fail:(\d+):(\d+)$/);
    return {
      cut: event.kind === "fail_penalty",
      cutPct: Math.round(Number(lift.penalty) * 100),
      nextCutPct: Math.round(
        regressionLadder(config.regressionRule)[Math.min(lift.fail_count, 2)] * 100,
      ),
      source: source ? { position: +source[1], setIndex: +source[2] } : null,
    };
  };

  const { moves, same } = nextLoads(
    planned.flatMap((ex) => {
      const next = nextOf(ex);
      if (!next) return [];
      const struck = ex.isPrimary && failOf(ex.liftKey) != null;
      return [{ next, rows: logsFor(ex), struck }];
    }),
  );
  const basicMoves = moves.filter((m) => m.next.isPrimary);
  const otherMoves = moves.filter((m) => !m.next.isPrimary);

  /* ── a re-test week: the RM that comes out, to take or leave ── */
  // Only sets with a noted reserve count.
  const basics = planned.filter((e) => e.isPrimary);
  const isRetest = !open && phase?.retest_week === session.week;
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
    ? basics.flatMap((ex) => {
        const lift = ctx.lifts.find((l) => l.key === ex.liftKey);
        if (!lift || logsFor(ex).length === 0) return [];
        const rm = retestRm(
          logsFor(ex).map((l) => ({
            weightKg: l.weight_kg == null ? null : Number(l.weight_kg),
            reps: l.reps,
            rir: l.rir == null ? null : Number(l.rir),
          })),
        );
        const taken = retestsTaken?.find(
          (m) => (m.payload as { lift_id?: unknown } | null)?.lift_id === lift.id,
        );
        return [
          {
            lift,
            rm,
            rmKg: rm ? roundToStep(rm.e1rmKg, config.roundingKg) : null,
            takenKg: taken?.value == null ? null : Number(taken.value),
          },
        ];
      })
    : [];
  // An old test is no longer on offer: the RM has moved since.
  const deciding = !isPast && retests.some((r) => r.rm && r.takenKg == null);

  /* ── what was done ─────────────────────────────────────────── */
  // The plan may have been edited since. A session that is history reads off
  // its own sets, and only one cut short has anything missing.
  const cutShort = !isPast && session.status !== "done";
  const done: Done[] = (isPast ? [] : planned)
    .filter((ex) => cutShort || logsFor(ex).length > 0)
    .map((ex) => ({
      key: ex.id,
      name: ex.name,
      loadMode: ex.loadMode,
      plannedSets: cutShort ? ex.sets : null,
      repMin: ex.repMin,
      outcome: null,
      logs: logsFor(ex),
    }));
  const offPlan = logs.filter((l) => isPast || !planned.some((ex) => isOf(l, ex)));
  for (const name of new Set(offPlan.map((l) => l.exercise_name))) {
    const rows = offPlan.filter((l) => l.exercise_name === name);
    const fail = isPast ? failOf(rows[0].lift_key) : null;
    done.push({
      key: `off-plan:${name}`,
      name,
      loadMode: planned.find((ex) => isOf(rows[0], ex))?.loadMode ?? null,
      plannedSets: null,
      repMin: null,
      outcome: fail ? (fail.cut ? "bajó la RM" : "se congeló el peso") : null,
      logs: rows,
    });
  }
  const plannedSets = done.reduce((acc, ex) => acc + (ex.plannedSets ?? 0), 0);

  const tonnageKg = Number(session.tonnage_kg);
  const facts = [
    plannedSets > 0
      ? `${logs.length} de ${plannedSets} series`
      : `${logs.length} ${logs.length === 1 ? "serie" : "series"}`,
    formatMinutes(session.duration_seconds),
    tonnageKg > 0 ? formatTonnage(tonnageKg) : null,
  ].filter(Boolean);
  const verdict = open
    ? "Sin terminar"
    : session.status === "partial"
      ? "Hecha en parte"
      : "Hecha";
  // The runner only opens sessions of the active plan, and one still open
  // goes on from the action.
  const correctHref = phase && !open ? `/sesion/${session.id}?corregir=1` : null;

  return (
    <Screen kind="strength" className="[--nav:0px]">
      <TopBar title={session.title || "Sesión"} />

      <div className="flex-1 pb-2">
        <div className="column">
          <Syncing />
        </div>

        {retests.map(({ lift, rm, rmKg, takenKg }) =>
          takenKg != null || (!isPast && rm && rmKg != null) ? (
            <Section key={lift.id} title={`RM de ${lift.name.toLowerCase()}`} className="pb-3">
              <Figure
                value={formatWeight(takenKg ?? rmKg!)}
                unit="kg"
                className={cn(HERO, "block text-[84px]")}
              />
              {rm ? (
                <p className="num mt-2 text-note text-mut">
                  Sale de {formatWeight(rm.weightKg)} kg × {rm.reps} con {rm.rir} en
                  reserva.
                  {takenKg == null
                    ? ` Ahora usas ${formatWeight(Number(lift.e1rm_kg))} kg.`
                    : ""}
                </p>
              ) : null}
              {takenKg == null ? (
                <RetestButton
                  liftId={lift.id}
                  liftName={lift.name}
                  rmKg={rmKg!}
                  currentKg={Number(lift.e1rm_kg)}
                  takenOn={today}
                  sessionId={session.id}
                  syncs={ctx.profile.sync_rm_after_retest}
                />
              ) : (
                <p className="mt-3 text-name">
                  {ctx.profile.sync_rm_after_retest
                    ? "Guardada. Es la RM que usas."
                    : "Guardada. Tu RM no cambia."}
                </p>
              )}
            </Section>
          ) : !isPast ? (
            <Section key={lift.id} title={`RM de ${lift.name.toLowerCase()}`} className="pb-3">
              <p className="text-note text-mut">
                Para calcularla falta cuántas reps te quedaban en la última serie.
              </p>
              <Link href={correctHref!} replace className={linkClass()}>
                Apuntarlo
              </Link>
            </Section>
          ) : null,
        )}

        {isPast || open ? null : (
          <Section title="La próxima vez" className="pb-3">
            {nextPhase ? (
              <p className="text-note text-mut">
                El {formatDayShort(nextPhase.starts_on as IsoDate)} empieza{" "}
                {nextPhase.name}, con otros ejercicios y otros pesos.
              </p>
            ) : !inPhase ? (
              <p className="text-note text-mut">
                Era la última semana del plan: aquí no queda otra.
              </p>
            ) : null}
            <div className="divide-y-2 divide-line">
              {basicMoves.map((m) => {
                const fail = failOf(m.next.liftKey);
                return (
                  <BasicMove key={m.next.id} move={m}>
                    {fail ? (
                      <div className="mt-1.5">
                        <p className="num text-note text-mut">
                          {fail.cut
                            ? `Te quedaste por debajo de las reps: tu RM baja un ${fail.cutPct} %.`
                            : "Una serie se quedó por debajo de las reps."}{" "}
                          {fail.nextCutPct > 0
                            ? `Otro fallo y la RM baja un ${fail.nextCutPct} %.`
                            : "Otro fallo y el peso se repite otra vez."}
                        </p>
                        {fail.source ? (
                          <UndoMiss
                            sessionId={session.id}
                            {...fail.source}
                            label={`Deshacer el fallo en ${m.next.name}`}
                          />
                        ) : null}
                      </div>
                    ) : null}
                  </BasicMove>
                );
              })}
            </div>
            {otherMoves.length > 0 ? (
              <div className="mt-1">
                {otherMoves.map(({ next, fromKg }) => (
                  <div
                    key={next.id}
                    className="flex min-h-12 items-center justify-between gap-3 py-1"
                  >
                    <span className="text-[18px] leading-tight font-semibold">
                      {next.name}
                    </span>
                    <span className="num flex flex-none items-center gap-1.5 text-[18px] font-extrabold whitespace-nowrap">
                      <span className="font-semibold text-mut">
                        {formatWeight(fromKg!)}
                      </span>
                      <ArrowRight role="img" aria-label="pasa a" size={18} strokeWidth={3} />
                      {next.weightLabel}
                    </span>
                  </div>
                ))}
              </div>
            ) : null}
            {same > 0 && inPhase ? (
              <p className="mt-1 text-note text-mut">
                {moves.length > 0 ? "El resto, igual." : "Los mismos pesos que hoy."}
              </p>
            ) : null}
          </Section>
        )}

        <Section title={verdict}>
          <p className="num -mt-1 text-note font-semibold text-mut">
            {isPast ? (
              <span className="block">{formatDayFull(session.scheduled_on)}</span>
            ) : null}
            {facts.join(" · ")}
          </p>
          {session.notes ? <p className="mt-2 text-note">{session.notes}</p> : null}
          <div className="mt-3">
            {done.map((ex) => (
              <DoneRow key={ex.key} ex={ex} href={correctHref} />
            ))}
          </div>
          {correctHref ? (
            <Link href={correctHref} replace className={linkClass("mt-1")}>
              Corregir
            </Link>
          ) : null}
        </Section>
      </div>

      <ActionBar className="pb-(--safe-bottom)">
        {open ? (
          <CtaLink href={`/sesion/${session.id}`}>Seguir sesión</CtaLink>
        ) : isPast ? (
          <BackButton />
        ) : (
          <CtaLink href="/" tone={deciding ? "quiet" : "main"} className="flex-1">
            Listo
          </CtaLink>
        )}
      </ActionBar>
    </Screen>
  );
}
