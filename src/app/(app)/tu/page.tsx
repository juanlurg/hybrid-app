import { List, Row, Screen, Section, TopBar } from "@/components/ui/kit";
import { requireAthlete } from "@/lib/data/athlete";
import { formatDayShort } from "@/lib/domain/calendar";
import { formatWeight, roundToStep } from "@/lib/engine";
import { createClient } from "@/lib/supabase/server";

import { backupAge, RULE_LABEL } from "./labels";
import { RmList, type RmLift } from "./rm-list";

/** My numbers, then my things: each row of the menu says how it stands. */
export default async function TuPage() {
  const { ctx, config, userId, today } = await requireAthlete();
  const p = ctx.profile;
  const supabase = await createClient();

  const [{ data: lastRetest }, { data: watch }, ...lastSets] = await Promise.all([
    supabase
      .from("measurements")
      .select("taken_on")
      .eq("user_id", userId)
      .eq("kind", "rm_estimate")
      .order("taken_on", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("watch_links")
      .select("last_error")
      .eq("user_id", userId)
      .maybeSingle(),
    // One query per lift: a shared limit would lose the lighter ones.
    ...ctx.lifts.map((l) =>
      supabase
        .from("set_logs")
        .select("weight_kg, reps, rir, logged_at")
        .eq("user_id", userId)
        .eq("lift_key", l.key)
        .not("weight_kg", "is", null)
        .not("reps", "is", null)
        .order("logged_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ),
  ]);

  const lifts: RmLift[] = ctx.lifts.map((l, i) => {
    const e1rmKg = Number(l.e1rm_kg);
    const penalty = Number(l.penalty);
    const set = lastSets[i].data;
    return {
      id: l.id,
      name: l.name,
      e1rmKg,
      heldAtKg: l.hold && l.hold_at_kg != null ? Number(l.hold_at_kg) : null,
      cut:
        penalty > 0
          ? {
              pct: Math.round(penalty * 100),
              rmKg: roundToStep(e1rmKg * (1 - penalty), config.roundingKg),
            }
          : null,
      lastSet: set && {
        weightKg: Number(set.weight_kg),
        reps: set.reps!,
        rir: set.rir,
        on: formatDayShort(set.logged_at.slice(0, 10)),
      },
    };
  });

  const backup = backupAge(p.last_export_at, today);
  const plates = p.plates_kg.length;

  return (
    <Screen>
      <TopBar title="Tú" />

      <Section
        kind="strength"
        title="Tus RM"
        right={
          lastRetest ? `Re-test ${formatDayShort(lastRetest.taken_on)}` : undefined
        }
      >
        {lifts.length > 0 ? (
          <RmList
            lifts={lifts}
            stepKg={config.roundingKg}
            barKg={config.barKg}
            today={today}
            syncs={p.sync_rm_after_retest}
          />
        ) : (
          <p className="text-note text-mut">
            Todavía no hay ninguna. Aparecen al empezar un plan con básicos.
          </p>
        )}
      </Section>

      <div className="column above-nav pt-2">
        <List>
          <Row
            href="/tu/copia"
            title="Copia de seguridad"
            sub={backup.label}
            value={
              backup.due ? (
                <span className="font-extrabold text-alert">Pendiente</span>
              ) : undefined
            }
          />
          <Row
            href="/tu/gimnasio"
            title="Mi gimnasio"
            sub={`Barra de ${formatWeight(config.barKg)} kg, ${plates} ${plates === 1 ? "disco" : "discos"}`}
          />
          <Row
            href="/tu/pantalla"
            title="Sesión y pantalla"
            sub={`Sonido ${p.rest_sound ? "sí" : "no"}, vibración ${p.rest_vibration ? "sí" : "no"}`}
          />
          <Row
            href="/tu/carrera"
            title="Carrera y reloj"
            sub={
              watch?.last_error ? (
                <span className="font-bold text-alert">El reloj ha fallado</span>
              ) : (
                `${p.lthr == null ? "Umbral sin medir" : `Umbral ${p.lthr}`}, ${watch ? "reloj conectado" : "sin reloj"}`
              )
            }
          />
          <Row
            href="/tu/pesos"
            title="Cómo se calculan los pesos"
            sub={`Regla ${RULE_LABEL[config.regressionRule].toLowerCase()}, de ${formatWeight(config.roundingKg)} en ${formatWeight(config.roundingKg)} kg`}
          />
          <Row
            href="/tu/cuenta"
            title="Cuenta"
            sub={[
              p.display_name,
              p.body_weight_kg == null
                ? null
                : `${formatWeight(Number(p.body_weight_kg))} kg`,
            ]
              .filter(Boolean)
              .join(", ")}
          />
        </List>
      </div>
    </Screen>
  );
}
