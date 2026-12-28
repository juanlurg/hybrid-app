"use client";

import { useState } from "react";

import { List, Row } from "@/components/ui/kit";

export interface CatalogEntry {
  id: string;
  name: string;
  equipment: string;
  pattern: string | null;
}

const EQUIPMENT: Record<string, string> = {
  barbell: "Barra",
  dumbbell: "Mancuernas",
  kettlebell: "Kettlebell",
  pulley: "Polea",
  machine: "Máquina",
  dip_bars: "Paralelas",
  band: "Banda",
  bodyweight: "Sin material",
};

const plain = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** The catalogue, the same kind of movement first when there is one to match. */
export function CatalogList({
  catalog,
  pattern,
  disabled,
  onPick,
}: {
  catalog: CatalogEntry[];
  pattern?: string | null;
  disabled: boolean;
  onPick: (entry: CatalogEntry) => void;
}) {
  const [query, setQuery] = useState("");
  const found = catalog.filter((c) => plain(c.name).includes(plain(query.trim())));
  const alike = pattern ? found.filter((c) => c.pattern === pattern) : [];
  const others = found.filter((c) => !alike.includes(c));

  const rows = (entries: CatalogEntry[]) => (
    <List>
      {entries.map((c) => (
        <Row
          key={c.id}
          title={c.name}
          value={EQUIPMENT[c.equipment]}
          chevron={false}
          onClick={() => {
            if (!disabled) onPick(c);
          }}
        />
      ))}
    </List>
  );

  return (
    // As tall with one match as with thirty, or the sheet jumps at each key.
    <div className="min-h-[70dvh]">
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Buscar"
        aria-label="Buscar ejercicio"
        className="h-14 w-full rounded-lg bg-well px-4 text-name text-on [&::-webkit-search-cancel-button]:appearance-none"
      />
      {alike.length > 0 ? (
        <section className="mt-3">
          <h3 className="text-note font-semibold text-mut">Trabajan lo mismo</h3>
          {rows(alike)}
        </section>
      ) : null}
      {others.length > 0 ? (
        <section className="mt-3">
          {alike.length > 0 ? (
            <h3 className="text-note font-semibold text-mut">Los demás</h3>
          ) : null}
          {rows(others)}
        </section>
      ) : null}
      {found.length === 0 ? (
        <p className="mt-4 text-note text-mut">
          Ninguno con ese nombre entre los que puedes hacer con tu material.
        </p>
      ) : null}
    </div>
  );
}
