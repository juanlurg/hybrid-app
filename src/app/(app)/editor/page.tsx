import { requireAthlete } from "@/lib/data/athlete";
import { createClient } from "@/lib/supabase/server";
import { hasGeminiKey } from "@/lib/ai/gemini";
import { changeOpSchema, type ChangeOp } from "@/lib/ai/schema";
import type { ProposalView } from "@/lib/actions/ai";
import {
  dateForPhaseDay,
  formatDayShort,
  type IsoDate,
} from "@/lib/domain/calendar";
import {
  groupOf,
  liftStateFrom,
  phaseEngineConfig,
  resolveExercise,
  type PhaseRow,
} from "@/lib/domain/plan";
import { planWarnings } from "@/lib/domain/plan-rules";
import { isDeloadWeek, weekInCycle } from "@/lib/engine";

import { SessionEditor } from "./session-editor";
import { WeekEditor, type PlanSession } from "./week-editor";

const WEEKDAYS = [
  "lunes",
  "martes",
  "miércoles",
  "jueves",
  "viernes",
  "sábado",
  "domingo",
];

/** The dates an edit of this phase reaches, in words. */
function scopeOf(phase: PhaseRow, today: IsoDate): string {
  // "17 ene" never breaks in two at the end of a line.
  const say = (date: IsoDate) => formatDayShort(date).replace(" ", "\u00a0");
  const from = phase.starts_on as IsoDate;
  const to = dateForPhaseDay({ startsOn: from }, phase.weeks, 6);
  if (to < today) return `Esta fase terminó el ${say(to)}`;
  return from > today
    ? `Vale del ${say(from)} al ${say(to)}`
    : `Vale desde hoy hasta el ${say(to)}`;
}

/** `ai_proposals.changes` and `.dropped` are jsonb another model wrote. */
function parseOps(raw: unknown): ChangeOp[] {
  return (Array.isArray(raw) ? raw : []).flatMap((c) => {
    const parsed = changeOpSchema.safeParse(c);
    return parsed.success ? [parsed.data] : [];
  });
}

export default async function EditorPage({
  searchParams,
}: {
  searchParams: Promise<{
    fase?: string | string[];
    sesion?: string | string[];
    /** "temporada" when it was opened there: that is where back goes. */
    desde?: string | string[];
  }>;
}) {
  const athlete = await requireAthlete();
  const { ctx, config, placement, today } = athlete;
  const params = await searchParams;
  const one = (v?: string | string[]) => (Array.isArray(v) ? v[0] : v);

  // Any phase is editable; today's is just the default. The template
  // actions are all id-scoped, so nothing below cares which phase it is.
  const phase =
    ctx.phases.find((p) => p.key === one(params.fase)) ??
    ctx.phases.find((p) => p.id === placement.phase.id)!;
  const isCurrentPhase = phase.id === placement.phase.id;
  const phaseWeek = isCurrentPhase ? placement.week : 1;
  const phaseConfig = phaseEngineConfig(config, phase);
  const scope = scopeOf(phase, today);
  const fromSeason = one(params.desde) === "temporada";
  const hrefOf = (key: string) =>
    `/editor?fase=${encodeURIComponent(key)}${fromSeason ? "&desde=temporada" : ""}`;

  const slots = ctx.slots.filter((s) => s.phase_id === phase.id);
  const dayOf = (slotId: string) =>
    ctx.days
      .filter((d) => d.phase_id === phase.id && d.slot_id === slotId)
      .map((d) => d.day_index)
      .sort((a, b) => a - b);
  const exercisesOf = (slotId: string) =>
    ctx.exercises
      .filter((e) => e.slot_id === slotId)
      .sort((a, b) => a.position - b.position);

  const supabase = await createClient();

  /* ── one session: its exercises ──────────────────────────────── */

  const open = slots.find(
    (s) => s.key === one(params.sesion) && s.session_type === "strength",
  );
  if (open) {
    // Only what this athlete can rack.
    const available = (ctx.profile.available_equipment ?? []).map(String);
    const { data: catalogRows } = await supabase
      .from("exercises")
      .select("id, name, equipment, pattern")
      .order("name");
    const liftsByKey = new Map(
      ctx.lifts.map((l) => [l.key, liftStateFrom(l)] as const),
    );
    const days = dayOf(open.id).map((i) => WEEKDAYS[i]);
    return (
      <SessionEditor
        slotId={open.id}
        title={open.title}
        scope={
          days.length > 0
            ? `Cada ${days.join(" y ")}. ${scope}.`
            : `Sin día en la semana. ${scope}.`
        }
        backHref={hrefOf(phase.key)}
        exercises={exercisesOf(open.id).map((row) => ({
          row,
          weightLabel: resolveExercise(
            row,
            phaseWeek,
            phaseConfig,
            liftsByKey,
            ctx.exerciseSlugs,
          ).weightLabel,
          // The cycle carries the basic's reps, over the row's own.
          repsByWeek:
            row.is_primary &&
            phaseConfig.progressionMode === "wave" &&
            phaseConfig.waveReps.some(Boolean),
        }))}
        catalog={(catalogRows ?? [])
          .filter((c) => available.includes(String(c.equipment)))
          .map((c) => ({ ...c, equipment: String(c.equipment) }))}
        patternOf={Object.fromEntries(
          (catalogRows ?? []).map((c) => [c.id, c.pattern]),
        )}
        config={config}
      />
    );
  }

  /* ── the week ────────────────────────────────────────────────── */

  const { data: proposal } = await supabase
    .from("ai_proposals")
    .select("*")
    .eq("user_id", athlete.userId)
    .eq("program_id", ctx.program.id)
    .in("status", ["pending", "applied"])
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const proposalPhase = ctx.phases.find((p) => p.id === proposal?.phase_id);
  const pending: ProposalView | null =
    proposal?.status === "pending"
      ? {
          id: proposal.id,
          question: proposal.question,
          rationale: proposal.rationale,
          changes: parseOps(proposal.changes),
          dropped: (Array.isArray(proposal.dropped)
            ? (proposal.dropped as Array<{ op?: unknown; reason?: unknown }>)
            : []
          ).flatMap((d) =>
            parseOps([d.op]).map((op) => ({ op, reason: String(d.reason ?? "") })),
          ),
          status: proposal.status,
        }
      : null;

  const sessions: PlanSession[] = slots.map((s) => {
    const group = groupOf(s.session_type);
    const rows = group === "strength" ? exercisesOf(s.id) : [];
    return {
      id: s.id,
      key: s.key,
      group,
      // Mobility and rest are both titled "Descanso".
      title: group === "mobility" ? "Movilidad" : s.title,
      sub:
        group === "strength"
          ? rows
              .filter((e) => e.is_primary)
              .map((e) => e.name)
              .join(", ")
          : group === "run"
            ? s.subtitle
            : group === "mobility"
              ? "20′"
              : "",
      days: dayOf(s.id),
    };
  });

  const warnings = planWarnings({
    slots: slots.map((s) => ({
      id: s.id,
      label: s.title,
      sessionType: s.session_type,
    })),
    exercises: slots
      .flatMap((s) => exercisesOf(s.id))
      .map((e) => ({ slotId: e.slot_id, sets: e.sets, isPrimary: e.is_primary })),
    days: Array.from({ length: 7 }, (_, dayIndex) => ({
      dayIndex,
      slotId: slots.find((s) => dayOf(s.id).includes(dayIndex))?.id ?? null,
    })),
  });

  return (
    <WeekEditor
      // A phase is a week of its own: nothing picked in one survives in another.
      key={phase.id}
      phase={{ id: phase.id, name: phase.name }}
      scope={scope}
      backHref={fromSeason ? "/temporada" : "/semana"}
      phases={ctx.phases.map((p) => ({
        href: hrefOf(p.key),
        name: p.name,
        dates: `${formatDayShort(p.starts_on as IsoDate)} a ${formatDayShort(
          dateForPhaseDay({ startsOn: p.starts_on as IsoDate }, p.weeks, 6),
        )}`,
        open: p.id === phase.id,
        current: p.id === placement.phase.id,
      }))}
      sessions={sessions}
      sessionHref={`${hrefOf(phase.key)}&sesion=`}
      warnings={warnings}
      cycle={{
        scope:
          phase.progression_mode === "fixed_pct"
            ? "fixed"
            : (phase.wave ?? []).map(Number).some((n) => n > 0)
              ? "phase"
              : "program",
        fixedPct: Math.round((phaseConfig.pctOfRm ?? 0.8) * 100),
        now: isCurrentPhase ? weekInCycle(phaseWeek, phaseConfig.cycleWeeks) : null,
        weeks: phaseConfig.wave.map((factor, i) => ({
          pct: Math.round(factor * 100),
          deload: isDeloadWeek(i + 1, phaseConfig),
        })),
        halvesSets: phaseConfig.autoDeload,
      }}
      coach={{
        hasKey: hasGeminiKey(),
        currentPhase: placement.phase.name,
        isCurrentPhase,
        threadId: proposal?.thread_id ?? null,
        proposal: pending,
        proposalPhase:
          proposalPhase && proposalPhase.id !== phase.id ? proposalPhase.name : null,
        applied:
          proposal?.status === "applied"
            ? { id: proposal.id, count: proposal.accepted_indices.length }
            : null,
      }}
    />
  );
}
