"use client";

import type { ReactNode } from "react";

import { Chip, linkClass, List } from "@/components/ui/kit";
import { Toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { formatWeight, round2 } from "@/lib/engine";
import type { Database } from "@/lib/supabase/database.types";

import { NumberRow } from "../edit-row";
import { useProfile } from "../use-profile";

type Kit = Database["public"]["Enums"]["equipment_kind"];

/** Bodyweight is not here: it can never be missing. */
const KITS: Array<{ value: Kit; label: string }> = [
  { value: "barbell", label: "Barra" },
  { value: "dumbbell", label: "Mancuernas" },
  { value: "kettlebell", label: "Kettlebells" },
  { value: "pulley", label: "Polea" },
  { value: "machine", label: "Máquinas" },
  { value: "dip_bars", label: "Paralelas" },
  { value: "band", label: "Bandas" },
];

const BARS = [20, 15, 10];
const PLATES = [25, 20, 15, 10, 5, 2.5, 1.25];
const BELLS = [8, 12, 16, 20, 24];

/** What the shop sells plus whatever odd size the athlete already owns. */
const sizes = (shop: number[], owned: number[], sign: 1 | -1) =>
  [...new Set([...shop, ...owned])].sort((a, b) => sign * (a - b));

/** "2,5 en 2,5 kg" */
const inSteps = (kg: number) => `${formatWeight(kg)} en ${formatWeight(kg)} kg`;

const toggled = <T,>(list: T[], item: T) =>
  list.includes(item) ? list.filter((x) => x !== item) : [...list, item];

export function GymForm({
  initial,
}: {
  initial: {
    available_equipment: Kit[];
    bar_kg: number;
    plates_kg: number[];
    dumbbell_step_kg: number;
    pulley_step_kg: number;
    kettlebells_kg: number[];
    rounding_kg: number;
  };
}) {
  const { profile, save, change, error, clearError } = useProfile(initial);
  const { plates_kg: plates, kettlebells_kg: bells, rounding_kg: stepKg } = profile;
  const has = (kit: Kit) => profile.available_equipment.includes(kit);

  const jumpKg = plates.length ? round2(Math.min(...plates) * 2) : null;
  const coarse = jumpKg != null && jumpKg > stepKg;

  return (
    <div className="column above-nav pt-6">
      <Group title="Con qué entrenas" sub="El coach solo propone ejercicios con este material.">
        <div className="flex flex-wrap gap-2">
          {KITS.map((kit) => (
            <Chip
              key={kit.value}
              active={has(kit.value)}
              onClick={() =>
                change({
                  available_equipment: toggled(profile.available_equipment, kit.value),
                })
              }
            >
              {kit.label}
            </Chip>
          ))}
        </div>
      </Group>

      {has("barbell") ? (
        <>
          <Group title="La barra">
            <div className="num flex flex-wrap gap-2">
              {sizes(BARS, [profile.bar_kg], -1).map((kg) => (
                <Chip
                  key={kg}
                  active={profile.bar_kg === kg}
                  onClick={() => change({ bar_kg: kg })}
                >
                  {formatWeight(kg)} kg
                </Chip>
              ))}
            </div>
          </Group>

          <Group title="Discos" sub="Marca los que tienes por pares.">
            <div className="num flex flex-wrap items-center gap-2">
              {sizes(PLATES, plates, -1).map((kg) => {
                const size = 44 + 9 * Math.sqrt(kg);
                return (
                  <button
                    key={kg}
                    type="button"
                    aria-pressed={plates.includes(kg)}
                    aria-label={`Discos de ${formatWeight(kg)} kg`}
                    onClick={() =>
                      change({
                        plates_kg: toggled(plates, kg).sort((a, b) => b - a),
                      })
                    }
                    style={{ width: size, height: size }}
                    className={cn(
                      "flex flex-none items-center justify-center rounded-full font-extrabold",
                      kg >= 10 ? "text-[22px]" : "text-note font-extrabold",
                      plates.includes(kg) ? "bg-cta text-on-cta" : "bg-well text-on",
                    )}
                  >
                    {formatWeight(kg)}
                  </button>
                );
              })}
            </div>
            <p
              className={cn(
                "num mt-3 text-note font-bold",
                (jumpKg == null || coarse) && "text-alert",
              )}
            >
              {jumpKg == null
                ? "Sin discos solo puedes cargar la barra vacía."
                : coarse
                  ? `Con estos discos no puedes cargar todos tus pesos, que van de ${inSteps(stepKg)}.`
                  : `Tus pesos van de ${inSteps(stepKg)}.`}
            </p>
            {jumpKg != null && jumpKg !== stepKg ? (
              <button
                type="button"
                onClick={() => change({ rounding_kg: jumpKg })}
                className={linkClass("num")}
              >
                Pasar a pesos de {inSteps(jumpKg)}
              </button>
            ) : null}
          </Group>
        </>
      ) : null}

      {has("kettlebell") ? (
        <Group title="Kettlebells">
          <div className="num flex flex-wrap gap-2">
            {sizes(BELLS, bells, 1).map((kg) => (
              <Chip
                key={kg}
                active={bells.includes(kg)}
                aria-label={`Kettlebell de ${formatWeight(kg)} kg`}
                onClick={() =>
                  change({ kettlebells_kg: toggled(bells, kg).sort((a, b) => a - b) })
                }
              >
                {formatWeight(kg)}
              </Chip>
            ))}
          </div>
        </Group>
      ) : null}

      {has("dumbbell") || has("pulley") || has("machine") ? (
        <Group title="De un peso al siguiente">
          <List className="-mt-2">
            {has("dumbbell") ? (
              <NumberRow
                title="Mancuernas"
                value={profile.dumbbell_step_kg}
                unit="kg"
                min={0.5}
                max={10}
                onSave={(dumbbell_step_kg) => save({ dumbbell_step_kg })}
              />
            ) : null}
            {has("pulley") || has("machine") ? (
              <NumberRow
                title="Polea y máquinas"
                value={profile.pulley_step_kg}
                unit="kg"
                min={0.5}
                max={10}
                onSave={(pulley_step_kg) => save({ pulley_step_kg })}
              />
            ) : null}
          </List>
        </Group>
      ) : null}

      <Toast message={error} onDismiss={clearError} />
    </div>
  );
}

function Group({
  title,
  sub,
  children,
}: {
  title: string;
  sub?: string;
  children: ReactNode;
}) {
  return (
    <section className="mb-8">
      <h2 className="text-lead">{title}</h2>
      {sub ? <p className="mt-1 text-note text-mut">{sub}</p> : null}
      <div className="mt-3">{children}</div>
    </section>
  );
}
