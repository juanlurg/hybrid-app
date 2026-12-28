"use client";

import { ArrowUpDown, Check, ChevronDown } from "lucide-react";
import Link from "next/link";
import { useCallback, useOptimistic, useState } from "react";

import {
  ActionBar,
  Cta,
  Fold,
  List,
  Problem,
  Row,
  Screen,
  Stepper,
  TopBar,
} from "@/components/ui/kit";
import { Sheet } from "@/components/ui/sheet";
import { Toast } from "@/components/ui/toast";
import { accentFor } from "@/components/day-accents";
import { cn } from "@/lib/cn";
import { DAY_INITIALS } from "@/lib/domain/calendar";
import type { SessionGroup } from "@/lib/domain/plan";
import { undoProposal } from "@/lib/actions/ai";
import { setDaySlot, setWaveStep, swapDays } from "@/lib/actions/program";

import { appliedLabel, CoachNote, CoachSheet, type CoachView } from "./coach";
import { useSave } from "./use-save";

export interface PlanSession {
  id: string;
  key: string;
  group: SessionGroup;
  title: string;
  /** What it asks for, to judge where it fits. */
  sub: string;
  /** Weekdays that hold it, 0 = Monday. Empty: it is in no week. */
  days: number[];
}

export interface Cycle {
  /** Which percentages the steppers move — or none in a fixed phase. */
  scope: "phase" | "program" | "fixed";
  fixedPct: number;
  /** The step this week is on; null when another phase is open. */
  now: number | null;
  weeks: Array<{ pct: number; deload: boolean }>;
  halvesSets: boolean;
}

const DAY_NAMES = [
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado",
  "Domingo",
];

const list = (days: number[]) =>
  days.map((d) => DAY_NAMES[d].toLowerCase()).join(" y ");

/** What a tap picked: a weekday, or a session that is on none. */
type Pick = { day: number } | { loose: string };

/**
 * A day of the week. The arrows pick it to trade places, and take the whole
 * band except where there is something to open: the exercises of a strength
 * day, while nothing is picked.
 */
function Band({
  session,
  day,
  picked,
  picking,
  href,
  onPick,
}: {
  session: PlanSession | undefined;
  day?: number;
  picked: boolean;
  /** Something is picked, this or another: any tap goes on with it. */
  picking: boolean;
  /** Its exercises. */
  href?: string;
  onPick: () => void;
}) {
  const title = session?.title ?? "Sin sesión";
  const name = day == null ? title : `${DAY_NAMES[day]}, ${title}`;
  const body = (
    <>
      {/* The day stands where /semana puts it. */}
      <span className="-ml-2 w-12 flex-none text-center text-lead text-fig">
        {day == null ? null : (
          <>
            <span aria-hidden>{DAY_INITIALS[day]}</span>
            <span className="sr-only">{DAY_NAMES[day]}</span>
          </>
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-lead text-fig">{title}</span>
        {session?.sub ? (
          <span className="mt-0.5 block truncate text-note text-mut">
            {session.sub}
          </span>
        ) : null}
      </span>
    </>
  );
  const opens = href != null && !picking;
  return (
    <div
      className={cn(
        "border-t-2 border-line bg-field first:border-t-0",
        `k-${session?.group ?? "rest"}`,
      )}
    >
      <div className={cn("relative bg-field text-on", picked && "k-inverse")}>
        <div className="column flex min-h-17 items-center gap-4 py-2">
          {opens ? (
            <Link
              href={href}
              className="flex min-w-0 flex-1 items-center gap-4 after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-3 focus-visible:after:-outline-offset-4 focus-visible:after:outline-on"
            >
              {body}
            </Link>
          ) : (
            body
          )}
          {picked ? (
            <span className="flex-none text-note font-bold">
              {day == null ? "¿Qué día?" : "¿Por cuál?"}
            </span>
          ) : null}
          <button
            type="button"
            aria-pressed={picked}
            aria-label={
              picked
                ? `${name}: dejarlo donde está`
                : !picking
                  ? `Mover ${name}`
                  : day == null
                    ? `Poner ${name}`
                    : `Cambiar por ${name}`
            }
            onClick={onPick}
            className={cn(
              "flex h-12 w-12 flex-none items-center justify-center rounded-md bg-well text-on",
              opens ? "relative" : "after:absolute after:inset-0",
            )}
          >
            <ArrowUpDown aria-hidden size={22} strokeWidth={2.75} />
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * The template week of a phase: two days trade places with their arrows, and
 * a strength day opens its exercises. With a day picked, the bar offers what
 * else it can be.
 */
export function WeekEditor({
  phase,
  scope,
  backHref,
  phases,
  sessions,
  sessionHref,
  warnings,
  cycle,
  coach,
}: {
  phase: { id: string; name: string };
  scope: string;
  /** Where it was opened from. */
  backHref: string;
  phases: Array<{
    href: string;
    name: string;
    dates: string;
    open: boolean;
    current: boolean;
  }>;
  sessions: PlanSession[];
  /** Prefix of a session's exercises; its key goes at the end. */
  sessionHref: string;
  warnings: Array<{ blocking: boolean; title: string; detail: string }>;
  cycle: Cycle;
  coach: CoachView;
}) {
  const [pick, setPick] = useState<Pick | null>(null);
  const [sheet, setSheet] = useState<"phase" | "other" | "coach" | null>(null);
  const [toast, setToast] = useState<{ text: string; undo?: () => void } | null>(null);
  const { save, pending } = useSave((text) => setToast({ text }));
  const dismiss = useCallback(() => setToast(null), []);

  const [week, showWeek] = useOptimistic(
    Array.from({ length: 7 }, (_, i) => sessions.find((s) => s.days.includes(i))),
  );
  const loose = sessions.filter(
    (s) => (s.group === "strength" || s.group === "run") && !week.includes(s),
  );

  const pickedDay = pick && "day" in pick ? pick.day : null;
  const picked =
    pickedDay != null
      ? week[pickedDay]
      : sessions.find((s) => pick && "loose" in pick && s.id === pick.loose);

  function swap(a: number, b: number, undo = true) {
    setPick(null);
    setToast(null);
    save(
      () => {
        showWeek(week.with(a, week[b]).with(b, week[a]));
        return swapDays(phase.id, a, b);
      },
      () => {
        if (!undo) return;
        const [first, second] = a < b ? [a, b] : [b, a];
        setToast({
          text: `${DAY_NAMES[first]} y ${DAY_NAMES[second].toLowerCase()} cambiados`,
          undo: () => swap(a, b, false),
        });
      },
    );
  }

  function put(day: number, session: PlanSession, undo = true) {
    const before = week[day];
    setPick(null);
    setSheet(null);
    setToast(null);
    save(
      () => {
        showWeek(week.with(day, session));
        return setDaySlot(phase.id, day, session.id);
      },
      () => {
        if (!undo || !before) return;
        setToast({
          text: `${DAY_NAMES[day]}: ${session.title}`,
          undo: () => put(day, before, false),
        });
      },
    );
  }

  function tapDay(day: number) {
    if (!pick) setPick({ day });
    else if ("loose" in pick) put(day, sessions.find((s) => s.id === pick.loose)!);
    else if (pick.day === day || week[pick.day] === week[day]) setPick(null);
    else swap(pick.day, day);
  }

  function tapLoose(session: PlanSession) {
    if (pickedDay != null) put(pickedDay, session);
    else setPick(picked === session ? null : { loose: session.id });
  }

  const hrefOf = (s: PlanSession | undefined) =>
    s?.group === "strength" ? sessionHref + encodeURIComponent(s.key) : undefined;
  const hasCoach = coach.hasKey || coach.proposal != null || coach.applied != null;

  const blocking = warnings.filter((w) => w.blocking);
  const advice = warnings.filter((w) => !w.blocking);

  return (
    <Screen>
      <TopBar title="Cambiar la semana" href={backHref} />

      <div className="column">
        <button
          type="button"
          onClick={() => setSheet("phase")}
          className="flex min-h-15 w-full items-center gap-3 pt-3 pb-1 text-left"
        >
          <span className="min-w-0 flex-1">
            <span className="num block text-name">{scope}</span>
            <span className="mt-0.5 block truncate text-note text-mut">
              {phase.name}
            </span>
          </span>
          <ChevronDown
            aria-label="Elegir otra fase"
            size={22}
            strokeWidth={2.5}
            className="flex-none text-mut"
          />
        </button>

        <CoachNote coach={coach} onOpen={() => setSheet("coach")} />
        {blocking.map((w) => (
          <Problem key={w.title}>
            {w.title}. {w.detail}
          </Problem>
        ))}

        {/* Two lines whatever it says: the days never move between two taps. */}
        <p className="min-h-17 py-3 text-note font-semibold text-mut">
          {!pick
            ? "Toca un día de fuerza para ver sus ejercicios, o las flechas para cambiar dos días entre sí."
            : "loose" in pick
              ? "Ahora toca el día en el que la quieres, o la misma sesión para dejarla."
              : "Ahora toca el día con el que se cambia, o el mismo para dejarlo."}
        </p>
      </div>

      <div className={cn(pending && "pointer-events-none")}>
        {week.map((session, day) => (
          <Band
            key={day}
            day={day}
            session={session}
            picked={pickedDay === day}
            picking={pick != null}
            href={hrefOf(session)}
            onPick={() => tapDay(day)}
          />
        ))}
        {loose.length > 0 ? (
          <>
            <h2 className="column py-3 text-note font-semibold text-mut">
              Sin día en la semana
            </h2>
            {loose.map((s) => (
              <Band
                key={s.id}
                session={s}
                picked={pickedDay == null && picked === s}
                picking={pick != null}
                href={hrefOf(s)}
                onPick={() => tapLoose(s)}
              />
            ))}
          </>
        ) : null}
      </div>

      <div className={cn("column pt-2", pickedDay != null || hasCoach ? "pb-6" : "above-nav")}>
        <List>
          {advice.length > 0 ? (
            <Fold
              title={
                advice.length === 1
                  ? "1 aviso sobre esta semana"
                  : `${advice.length} avisos sobre esta semana`
              }
            >
              {/* Three long sessions are one piece of advice. */}
              {[...new Set(advice.map((w) => w.detail))].map((detail) => (
                <div key={detail} className="pb-3">
                  {advice
                    .filter((w) => w.detail === detail)
                    .map((w) => (
                      <p key={w.title} className="num text-note font-bold">
                        {w.title}
                      </p>
                    ))}
                  <p className="mt-0.5 text-note text-mut">{detail}</p>
                </div>
              ))}
            </Fold>
          ) : null}
          <CycleFold cycle={cycle} phaseId={phase.id} save={save} />
        </List>
      </div>

      {pickedDay != null ? (
        <ActionBar>
          <Cta onClick={() => setSheet("other")}>Poner otra sesión</Cta>
        </ActionBar>
      ) : hasCoach ? (
        <ActionBar>
          <Cta tone="quiet" className="flex-1" onClick={() => setSheet("coach")}>
            Tu entrenador
          </Cta>
        </ActionBar>
      ) : null}

      <Sheet open={sheet === "phase"} onClose={() => setSheet(null)} title="¿Qué fase?">
        <List>
          {phases.map((p) => (
            <Row
              key={p.href}
              title={p.name}
              sub={p.dates}
              value={p.current ? "ahora" : null}
              lead={
                <Check
                  aria-label={p.open ? "En pantalla" : undefined}
                  aria-hidden={!p.open}
                  size={20}
                  strokeWidth={3}
                  className={cn("flex-none", !p.open && "invisible")}
                />
              }
              chevron={false}
              href={p.href}
            />
          ))}
        </List>
      </Sheet>

      <Sheet
        open={sheet === "other" && pickedDay != null}
        onClose={() => setSheet(null)}
        title={pickedDay == null ? "" : `${DAY_NAMES[pickedDay]}, en vez de ${picked?.title ?? "nada"}`}
      >
        <List>
          {sessions
            .filter((s) => s !== picked)
            .map((s) => (
              <Row
                key={s.id}
                lead={
                  <span
                    aria-hidden
                    className="h-6 w-2 flex-none rounded-full"
                    style={{ background: accentFor(s.group) }}
                  />
                }
                title={s.title}
                value={s.days.length > 0 ? `también el ${list(s.days)}` : "sin día"}
                chevron={false}
                onClick={() => put(pickedDay!, s)}
              />
            ))}
        </List>
        {picked?.group === "run" ? (
          <p className="mt-4 text-note text-mut">
            Lo que corres dentro de la sesión se cambia a través del entrenador.
          </p>
        ) : null}
      </Sheet>

      <CoachSheet
        open={sheet === "coach"}
        onClose={() => setSheet(null)}
        coach={coach}
        onApplied={(id, count) => {
          setSheet(null);
          setToast({
            text: appliedLabel(count),
            undo: () => {
              setToast(null);
              save(() => undoProposal(id));
            },
          });
        }}
      />

      <Toast
        message={toast?.text ?? null}
        action={toast?.undo ? "Deshacer" : undefined}
        onAction={toast?.undo}
        onDismiss={dismiss}
      />
    </Screen>
  );
}

/** What each week of the cycle asks of the RM. Read a tenth as often as the week. */
function CycleFold({
  cycle,
  phaseId,
  save,
}: {
  cycle: Cycle;
  phaseId: string;
  save: ReturnType<typeof useSave>["save"];
}) {
  const [weeks, nudge] = useOptimistic(
    cycle.weeks,
    (current, { index, delta }: { index: number; delta: number }) =>
      current.map((w, i) => (i === index ? { ...w, pct: w.pct + delta } : w)),
  );
  if (cycle.scope === "fixed") {
    return (
      <Row
        title="Porcentaje de tu RM"
        sub="El mismo todas las semanas de esta fase."
        value={`${cycle.fixedPct} %`}
      />
    );
  }
  const step = (index: number, delta: number) =>
    save(() => {
      nudge({ index, delta });
      return setWaveStep(index, delta / 100, phaseId);
    });
  return (
    <Fold
      title="Porcentaje de tu RM por semana"
      sub={cycle.now == null ? undefined : `Esta semana, ${weeks[cycle.now].pct} %`}
    >
      <p className="text-note text-mut">
        {cycle.scope === "phase"
          ? "Vale solo para esta fase."
          : "Vale para todo el programa, no solo para esta fase."}{" "}
        De aquí salen los pesos de los básicos, en ciclos de {weeks.length} semanas.
      </p>
      <List className="mt-1">
        {weeks.map((w, i) => (
          <Row
            key={i}
            title={`Semana ${i + 1}`}
            sub={
              [
                i === cycle.now ? "ahora" : null,
                w.deload
                  ? cycle.halvesSets
                    ? "descarga, mitad de series"
                    : "descarga"
                  : null,
              ]
                .filter(Boolean)
                .join(" · ") || undefined
            }
            value={
              <Stepper
                label={`el porcentaje de la semana ${i + 1}`}
                value={`${w.pct} %`}
                onDecrement={() => step(i, -1)}
                onIncrement={() => step(i, 1)}
              />
            }
          />
        ))}
      </List>
    </Fold>
  );
}
