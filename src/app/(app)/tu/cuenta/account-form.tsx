"use client";

import { List, Row } from "@/components/ui/kit";

import { EditRow, NumberRow } from "../edit-row";
import { useProfile } from "../use-profile";

export function AccountForm({
  initial,
  email,
}: {
  initial: { display_name: string; body_weight_kg: number | null };
  email: string | null;
}) {
  const { profile, save } = useProfile(initial);

  return (
    <List>
      <EditRow
        title="Nombre"
        value={profile.display_name || "Sin poner"}
        initial={profile.display_name}
        onSave={async (raw) => {
          const name = raw.trim();
          if (!name || name.length > 40) return "Escribe entre 1 y 40 letras.";
          return save({ display_name: name });
        }}
      />
      <NumberRow
        title="Peso corporal"
        sub="Lo tiene en cuenta el coach"
        value={profile.body_weight_kg}
        unit="kg"
        min={35}
        max={250}
        onSave={(body_weight_kg) => save({ body_weight_kg })}
      />
      <Row
        title="Correo"
        sub={<span className="break-all">{email ?? "Sin correo"}</span>}
      />
    </List>
  );
}
