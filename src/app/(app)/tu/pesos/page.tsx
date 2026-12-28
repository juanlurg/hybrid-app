import { Figure, Fold, List, Row, Screen, Section, TopBar } from "@/components/ui/kit";
import { requireAthlete } from "@/lib/data/athlete";
import { formatDayShort } from "@/lib/domain/calendar";
import { liftStateFrom, phaseEngineConfig } from "@/lib/domain/plan";
import { formatWeight, regressionLadder, workingWeight } from "@/lib/engine";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";

import { RULE_LABEL } from "../labels";
import { EngineForm } from "./engine-form";
import { LiftPicker } from "./lift-picker";

type EventRow = Pick<
  Database["public"]["Tables"]["engine_events"]["Row"],
  "id" | "created_at" | "kind" | "title" | "detail" | "reverted_at"
>;

const EVENT_COLUMNS = "id, created_at, kind, title, detail, reverted_at";

/** How many changes of a lift show before the rest fold. */
const RECENT = 5;

const ORDINALS = ["Primer fallo", "Segundo seguido", "Tercero seguido"];

/** In the page of the lift its name is a repeat; the stored title carries it. */
const EVENT_TITLE: Partial<Record<EventRow["kind"], string>> = {
  clean_reset: "Sesión completa, sin fallos",
  manual_rm: "RM cambiada a mano",
};

function Change({ event: e, ofLift }: { event: EventRow; ofLift: boolean }) {
  const title = (ofLift && EVENT_TITLE[e.kind]) || e.title;
  // The log explains the rule every time; here what changed is enough.
  const detail = ofLift ? e.detail.split(/[.;] /)[0] : e.detail;
  return (
    <Row
      title={e.reverted_at ? <s className="font-medium">{title}</s> : title}
      sub={e.reverted_at ? "Deshecho" : detail || undefined}
      value={formatDayShort(e.created_at.slice(0, 10))}
      className="items-start"
    />
  );
}

/**
 * Why a lift weighs what it weighs this week, what a miss does to it and
 * everything that has changed it so far. The rules live folded at the end.
 */
export default async function PesosPage({
  searchParams,
}: {
  searchParams: Promise<{ lift?: string | string[] }>;
}) {
  const { ctx, config, placement, userId } = await requireAthlete();
  const p = ctx.profile;
  const requested = (await searchParams).lift;
  const liftRow = ctx.lifts.find((l) => l.key === requested) ?? ctx.lifts[0];

  const supabase = await createClient();
  const events = () =>
    supabase
      .from("engine_events")
      .select(EVENT_COLUMNS)
      .eq("user_id", userId)
      .order("created_at", { ascending: false });
  const [{ data: ofLift }, { data: rest }] = await Promise.all([
    liftRow ? events().eq("lift_id", liftRow.id) : { data: [] },
    // Accessories, the plan, the zones: what no lift owns.
    events()
      .is("lift_id", null)
      .or(`program_id.eq.${ctx.program.id},program_id.is.null`)
      .limit(40),
  ]);
  const changes = ofLift ?? [];

  const names = (kind: "lower" | "upper") =>
    ctx.lifts.filter((l) => l.kind === kind).map((l) => l.name).join(", ");

  return (
    <Screen>
      <TopBar title="Tus pesos" href="/tu" />

      {liftRow ? (
        <LiftSum
          picker={
            <LiftPicker
              lifts={ctx.lifts.map((l) => ({ key: l.key, name: l.name }))}
              active={liftRow.key}
            />
          }
          lift={liftStateFrom(liftRow)}
          week={placement.week}
          config={phaseEngineConfig(
            config,
            ctx.phases.find((phase) => phase.id === placement.phase.id)!,
          )}
        />
      ) : (
        <p className="column pt-7 text-note text-mut">
          Este plan no tiene básicos con RM, así que no hay pesos que calcular.
        </p>
      )}

      {liftRow ? (
        <Section title="Si fallas una serie">
          <List className="-mt-1">
            {regressionLadder(config.regressionRule).map((cut, i) => (
              <Row
                key={i}
                title={ORDINALS[i]}
                sub={
                  cut === 0
                    ? "El peso se repite en vez de subir"
                    : `La RM baja un ${Math.round(cut * 100)}\u00a0%${
                        i === 2 ? " y toca descarga: 2 series al 70\u00a0%" : ""
                      }`
                }
                value={
                  liftRow.fail_count === i + 1 ? (
                    <span className="font-extrabold text-on">Estás aquí</span>
                  ) : undefined
                }
              />
            ))}
          </List>
          <p className="mt-2 text-note text-mut">
            Es fallo quedarte por debajo de las reps en un básico; los accesorios no
            cuentan. Si completas todas las series, vuelves a empezar de cero.
          </p>
        </Section>
      ) : null}

      <Section title="Cambios" className="above-nav pt-3">
        {changes.length > 0 ? (
          <List className="-mt-1">
            {changes.slice(0, RECENT).map((e) => (
              <Change key={e.id} event={e} ofLift />
            ))}
          </List>
        ) : (
          <p className="pb-2 text-note text-mut">
            {liftRow ? `${liftRow.name} no ha cambiado todavía.` : "Todavía ninguno."}
          </p>
        )}
        {changes.length > RECENT ? (
          <Fold title={`${changes.length - RECENT} anteriores`} className="border-t-2 border-line">
            <List>
              {changes.slice(RECENT).map((e) => (
                <Change key={e.id} event={e} ofLift />
              ))}
            </List>
          </Fold>
        ) : null}
        {rest?.length ? (
          <Fold title="Accesorios y plan" className="border-t-2 border-line">
            <List>
              {rest.map((e) => (
                <Change key={e.id} event={e} ofLift={false} />
              ))}
            </List>
          </Fold>
        ) : null}
        <Fold
          title="Cambiar cómo se calcula"
          sub={`Regla ${RULE_LABEL[config.regressionRule].toLowerCase()}, de ${formatWeight(config.roundingKg)} en ${formatWeight(config.roundingKg)} kg, RIR ${p.target_rir}`}
          className="border-t-2 border-line"
        >
          <EngineForm
            initial={{
              regression_rule: p.regression_rule,
              rounding_kg: Number(p.rounding_kg),
              inc_lower_kg: Number(p.inc_lower_kg),
              inc_upper_kg: Number(p.inc_upper_kg),
              target_rir: p.target_rir,
              auto_deload: p.auto_deload,
              sync_rm_after_retest: p.sync_rm_after_retest,
            }}
            lifts={{ lower: names("lower"), upper: names("upper") }}
          />
        </Fold>
      </Section>
    </Screen>
  );
}

/** The week's weight and the sum that gives it, straight from the engine. */
function LiftSum({
  picker,
  lift,
  week,
  config,
}: {
  picker: React.ReactNode;
  lift: ReturnType<typeof liftStateFrom>;
  week: number;
  config: ReturnType<typeof phaseEngineConfig>;
}) {
  const b = workingWeight(lift, week, config);
  const step = `${formatWeight(b.roundingKg)} en ${formatWeight(b.roundingKg)} kg`;
  const pct = `× ${Math.round(b.waveFactor * 100)} %`;

  const terms: Array<[string, string]> = [["Tu RM", `${formatWeight(b.e1rmKg)} kg`]];
  if (b.penalty > 0) {
    terms.push(["Bajada por fallos", `−${Math.round(b.penalty * 100)} %`]);
  }
  if (b.cycleBumpKg > 0) {
    terms.push([
      b.cycle === 2 ? "1 ciclo completado" : `${b.cycle - 1} ciclos completados`,
      `+${formatWeight(b.cycleBumpKg)} kg`,
    ]);
  }
  terms.push([
    config.progressionMode === "fixed_pct"
      ? "Igual toda la fase"
      : b.isDeload
        ? "Semana de descarga"
        : "Lo que toca esta semana",
    pct,
  ]);
  terms.push([`De ${step}`, `${formatWeight(b.uncappedKg)} kg`]);
  if (b.isHeld) {
    terms.push(["Congelado por un fallo", `${formatWeight(b.workingKg)} kg`]);
  }

  // A hold is a cap: some weeks ask for less and it does not show.
  const waiting = lift.hold && lift.holdAtKg != null && !b.isHeld;

  return (
    <Section kind="strength" className="pt-5">
      {picker}
      <div className="mt-6 flex items-baseline justify-between gap-2">
        <h2 className="text-lead whitespace-nowrap">Esta semana</h2>
        <Figure value={formatWeight(b.workingKg)} unit="kg" className="text-title max-[380px]:text-[52px]" />
      </div>
      <dl className="mt-3 divide-y-2 divide-line border-t-2 border-line">
        {terms.map(([label, value]) => (
          <div key={label} className="flex min-h-11 items-center justify-between gap-3">
            <dt className="num text-note text-mut">{label}</dt>
            <dd className="num text-name">{value}</dd>
          </div>
        ))}
      </dl>
      {b.isHeld || waiting ? (
        <p className="num mt-2 text-note text-mut">
          {b.isHeld
            ? "Vuelve a subir cuando completes todas las series con ese peso."
            : `Por un fallo no pasará de ${formatWeight(lift.holdAtKg!)} kg hasta que completes todas las series con ese peso.`}
        </p>
      ) : null}
    </Section>
  );
}
