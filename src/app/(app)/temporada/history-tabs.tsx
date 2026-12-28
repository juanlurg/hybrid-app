"use client";

import { useState, type ReactNode } from "react";

import { Segmented } from "@/components/ui/legacy-kit";

const TABS = [
  { value: "constancia", label: "Constancia" },
  { value: "records", label: "Récords" },
  { value: "registro", label: "Registro" },
  { value: "carrera", label: "Carrera" },
] as const satisfies ReadonlyArray<{ value: string; label: string }>;

type TabKey = (typeof TABS)[number]["value"];

/**
 * Four ledgers, one at a time: ~90 data points in a single scroll read
 * as noise. Panes stay mounted (hidden, not unmounted) so
 * the log's filter and an expanded row survive switching away.
 */
export function HistoryTabs({
  constancia,
  records,
  registro,
  carrera,
}: Record<TabKey, ReactNode>) {
  const [tab, setTab] = useState<TabKey>("constancia");
  const panes: Record<TabKey, ReactNode> = {
    constancia,
    records,
    registro,
    carrera,
  };

  return (
    <>
      <Segmented
        className="mx-5 mt-5"
        value={tab}
        options={TABS}
        onChange={setTab}
      />
      {TABS.map((t) => (
        <div key={t.value} hidden={tab !== t.value}>
          {panes[t.value]}
        </div>
      ))}
    </>
  );
}
