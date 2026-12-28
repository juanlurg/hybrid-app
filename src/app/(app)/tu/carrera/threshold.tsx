"use client";

import { Figure, Fold, Section } from "@/components/ui/kit";
import { hrZones } from "@/lib/engine/run";

import { NumberRow } from "../edit-row";
import { useProfile } from "../use-profile";

export function Threshold({ initial }: { initial: { lthr: number | null } }) {
  const { profile, save } = useProfile(initial);
  const { lthr } = profile;

  return (
    <Section kind="run">
      <NumberRow
        title="Pulso umbral"
        sub={
          lthr == null
            ? "Mientras tanto, guíate por la sensación"
            : "De aquí salen tus zonas"
        }
        value={lthr}
        shown={lthr == null ? "Sin medir" : <Figure value={lthr} unit="ppm" />}
        unit="ppm"
        min={100}
        max={230}
        whole
        onSave={(next) => save({ lthr: next })}
      >
        <Fold title="No lo sé" className="mt-3 border-t-2 border-line">
          <p className="text-note text-mut">
            Es el pulso más alto que aguantas cerca de una hora. Para medirlo,
            calienta 15′ y corre 30′ en llano tan fuerte como puedas sin parar:
            tu umbral es el pulso medio de los últimos 20′.
          </p>
        </Fold>
      </NumberRow>
      <dl className="mt-2 border-t-2 border-line pt-2">
        {/* Without a threshold the pulses are made up; how a zone feels is not. */}
        {hrZones(lthr ?? 0).map((z) => (
          <div key={z.key} className="flex min-h-11 items-center gap-3 py-1.5">
            <dt className="flex min-w-0 flex-1 items-baseline gap-3">
              <span className="w-7 flex-none text-name">{z.key}</span>
              <span className="text-note text-mut">{z.label}</span>
            </dt>
            {lthr == null ? null : (
              <dd className="num flex-none text-name">
                {z.hiBpm == null
                  ? `desde ${z.loBpm}`
                  : z.key === "Z1"
                    ? `hasta ${z.hiBpm}`
                    : `${z.loBpm}–${z.hiBpm}`}
              </dd>
            )}
          </div>
        ))}
      </dl>
    </Section>
  );
}
