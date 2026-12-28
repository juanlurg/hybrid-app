"use client";

import { Check, ChevronDown } from "lucide-react";
import { useCallback, useOptimistic, useState } from "react";

import {
  ActionBar,
  Cta,
  CtaLink,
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
  /** Exercises in it; only strength has them here. */
  count: number;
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

function Band({
  session,
  day,
  picked,
  onClick,
}: {
  session: PlanSession | undefined;
  day?: number;
  picked: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={picked}
      onClick={onClick}
      className={cn(
        "block w-full border-t-2 border-line bg-field text-left first:border-t-0 focus-visible:-outline-offset-4",
        `k-${session?.group ?? "rest"}`,
      )}
    >
      <span className={cn("block bg-field text-on", picked && "k-inverse")}>
        <span className="column flex min-h-17 items-center gap-4 py-2">
          <span className="w-10 flex-none text-lead text-fig">
            {day == null ? null : (
              <>
                <span aria-hidden>{DAY_INITIALS[day]}</span>
                <span className="sr-only">{DAY_NAMES[day]}</span>
              </>
            )}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-lead text-fig">
              {session?.title ?? "Sin sesión"}
            </span>
            {session?.sub ? (
              <span className="mt-0.5 block truncate text-note text-mut">
                {session.sub}
              </span>
            ) : null}
          </span>
          {picked ? (
            <span className="flex-none text-note font-bold">
              {day == null ? "¿Qué día?" : "¿Por cuál?"}
            </span>
          ) : null}
        </span>
      </span>
    </button>
  );
}

/**
 * The template week of a phase: tap two days and they trade places. With one
 * picked, the bar offers what else that day can be.
 */
export function WeekEditor({
  phase,
  scope,
  phases,
  sessions,
  sessionHref,
  warnings,
  cycle,
  coach,
}: {
  phase: { id: string; name: string };
  scope: string;
  phases: Array<{
    key: string;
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
  const [sheet, setSheet] = useState<"phase" | "exercises" | "other" | "coach" | null>(
    null,
  );
  const [toast, setToast] = useState<{ text: string; undo?: () => void } | null>(null);
  const { save, pending } = useSave((text) => setToast({ text }));
  const dismiss = useCallback(() => setToast(null), []);

  const [week, showWeek] = useOptimistic(
    Array.from({ length: 7 }, (_, i) => sessions.find((s) => s.days.includes(i))),
  );
  const loose = sessions.filter(
    (s) => (s.group === "strength" || s.group === "run") && !week.includes(s),
  );
  const strength = sessions.filter((s) => s.group === "strength");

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

  const blocking = warnings.filter((w) => w.blocking);
  const advice = warnings.filter((w) => !w.blocking);

  return (
    <Screen>
      <TopBar title="Cambiar la semana" href="/semana" />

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

        <p className="py-3 text-note font-semibold text-mut">
          {!pick
            ? "Toca dos días para cambiarlos entre sí."
            : "loose" in pick
              ? "Ahora toca el día en el que la quieres."
              : "Ahora toca el día con el que se cambia."}
        </p>
      </div>

      <div className={cn(pending && "pointer-events-none")}>
        {week.map((session, day) => (
          <Band
            key={day}
            day={day}
            session={session}
            picked={pickedDay === day}
            onClick={() => tapDay(day)}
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
                onClick={() => tapLoose(s)}
              />
            ))}
          </>
        ) : null}
      </div>

      <div className="column pt-2 pb-6">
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

      <ActionBar>
        {picked?.group === "strength" ? (
          <CtaLink href={sessionHref + encodeURIComponent(picked.key)}>
            Ejercicios
          </CtaLink>
        ) : pickedDay != null ? (
          <Cta onClick={() => setSheet("other")}>Poner otra sesión</Cta>
        ) : (
          <Cta onClick={() => setSheet("exercises")}>Ejercicios</Cta>
        )}
        {picked?.group === "strength" && pickedDay != null ? (
          <Cta tone="quiet" onClick={() => setSheet("other")}>
            Otra sesión
          </Cta>
        ) : !pick && (coach.hasKey || coach.proposal || coach.applied) ? (
          <Cta tone="quiet" onClick={() => setSheet("coach")}>
            Entrenador
          </Cta>
        ) : null}
      </ActionBar>

      <Sheet open={sheet === "phase"} onClose={() => setSheet(null)} title="¿Qué fase?">
        <List>
          {phases.map((p) => (
            <Row
              key={p.key}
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
              href={p.current ? "/editor" : `/editor?fase=${encodeURIComponent(p.key)}`}
            />
          ))}
        </List>
      </Sheet>

      <Sheet
        open={sheet === "exercises"}
        onClose={() => setSheet(null)}
        title="Ejercicios"
      >
        <List>
          {strength.map((s) => (
            <Row
              key={s.id}
              title={s.title}
              sub={s.sub}
              value={s.days.length > 0 ? list(s.days) : "sin día"}
              href={sessionHref + encodeURIComponent(s.key)}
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
