"use client";

import type { ReactNode } from "react";

import { Chip, List, Row, Segmented, Toggle } from "@/components/ui/kit";
import { Toast } from "@/components/ui/toast";
import { formatWeight, type RegressionRule } from "@/lib/engine";

import { NumberRow } from "../edit-row";
import { RULE_LABEL } from "../labels";
import { useProfile } from "../use-profile";

const RULES = (["conservative", "standard", "aggressive"] as const).map((value) => ({
  value,
  label: RULE_LABEL[value],
}));

/** The presets plus whatever is stored, so the screen never shows none. */
const withCurrent = <T,>(presets: T[], current: T) =>
  presets.includes(current) ? presets : [...presets, current];

/** The rules behind every weight to come. Set once, so they stay folded. */
export function EngineForm({
  initial,
  lifts,
}: {
  initial: {
    regression_rule: RegressionRule;
    rounding_kg: number;
    inc_lower_kg: number;
    inc_upper_kg: number;
    target_rir: string;
    auto_deload: boolean;
    sync_rm_after_retest: boolean;
  };
  /** Which lifts each increment moves. */
  lifts: { lower: string; upper: string };
}) {
  const { profile, save, change, error, clearError } = useProfile(initial);

  return (
    <>
      <p className="text-note text-mut">
        Cambia los pesos que vienen, nunca los ya hechos.
      </p>
      <Choice title="Si fallas una serie">
        <Segmented
          value={profile.regression_rule}
          options={RULES}
          onChange={(regression_rule) => change({ regression_rule })}
        />
      </Choice>
      <Choice title="Los pesos van de">
        <div className="num flex flex-wrap gap-2">
          {withCurrent([1.25, 2.5, 5], profile.rounding_kg).map((kg) => (
            <Chip
              key={kg}
              active={profile.rounding_kg === kg}
              onClick={() => change({ rounding_kg: kg })}
            >
              {formatWeight(kg)} en {formatWeight(kg)}
            </Chip>
          ))}
        </div>
      </Choice>
      <Choice title="RIR en los básicos">
        <div className="num flex flex-wrap gap-2">
          {withCurrent(["0-1", "1-3", "2-4"], profile.target_rir).map((rir) => (
            <Chip
              key={rir}
              active={profile.target_rir === rir}
              onClick={() => change({ target_rir: rir })}
            >
              {rir}
            </Chip>
          ))}
        </div>
      </Choice>
      <List className="mt-4 border-t-2 border-line">
        <NumberRow
          title="Subida por ciclo, pierna"
          sub={lifts.lower}
          value={profile.inc_lower_kg}
          unit="kg"
          min={0}
          max={20}
          onSave={(inc_lower_kg) => save({ inc_lower_kg })}
        />
        <NumberRow
          title="Subida por ciclo, torso"
          sub={lifts.upper}
          value={profile.inc_upper_kg}
          unit="kg"
          min={0}
          max={10}
          onSave={(inc_upper_kg) => save({ inc_upper_kg })}
        />
        <Row
          title="Descarga automática"
          sub="La última semana del ciclo va a mitad de series"
          value={
            <Toggle
              label="Descarga automática"
              checked={profile.auto_deload}
              onChange={(auto_deload) => change({ auto_deload })}
            />
          }
        />
        <Row
          title="El re-test cambia la RM"
          sub={
            profile.sync_rm_after_retest
              ? "Solo si la aceptas"
              : "Ahora solo se apunta, la RM no se mueve"
          }
          value={
            <Toggle
              label="El re-test cambia la RM"
              checked={profile.sync_rm_after_retest}
              onChange={(sync_rm_after_retest) => change({ sync_rm_after_retest })}
            />
          }
        />
      </List>
      <Toast message={error} onDismiss={clearError} />
    </>
  );
}

function Choice({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mt-5">
      <h3 className="mb-2 text-name">{title}</h3>
      {children}
    </div>
  );
}
