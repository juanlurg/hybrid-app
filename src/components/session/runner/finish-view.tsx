"use client";

import type { ReactNode } from "react";

import { Cta, linkClass } from "@/components/ui/kit";

/**
 * Every set done. Closing the session is an explicit tap: a mis-tap on the
 * last set must not register a day by accident.
 */
export function FinishView({
  sets,
  note,
  onNote,
  pending,
  finishLabel,
  onCorrect,
  onFinish,
  children,
}: {
  sets: number;
  note: string;
  onNote: (note: string) => void;
  pending: boolean;
  finishLabel: string;
  /** Opens the list, to go back into any set. */
  onCorrect: () => void;
  onFinish: () => void;
  /** `AfterSet` for the last one; absent when the session was reopened. */
  children: ReactNode;
}) {
  return (
    <>
      <div className="column flex min-h-0 flex-1 flex-col overflow-y-auto pt-6 [@media(max-height:700px)]:pt-3">
        <p className="num -ml-1 text-[170px] leading-[0.8] font-extrabold tracking-[-0.055em] text-fig [@media(max-height:700px)]:text-[104px]">
          {sets}
        </p>
        <h1 className="mt-5 text-head text-fig [@media(max-height:700px)]:mt-3 [@media(max-height:700px)]:text-lead">
          series. Ya está.
        </h1>
        <div className="flex-1" />
        {children}
        <div className="pt-4 [@media(max-height:700px)]:pt-2">
          <NoteField
            value={note}
            onChange={onNote}
            placeholder="Nota de la sesión, si quieres"
            rows={1}
          />
        </div>
        <button type="button" onClick={onCorrect} className={linkClass("mt-1 self-start")}>
          Corregir otra serie
        </button>
      </div>
      <div className="mx-auto flex w-full max-w-[600px] flex-none px-[22px] pt-2 pb-[calc(16px+var(--safe-bottom))] [@media(max-height:700px)]:pb-[calc(10px+var(--safe-bottom))]">
        <Cta
          disabled={pending}
          onClick={onFinish}
          className="min-h-[72px] text-[26px] [@media(max-height:700px)]:min-h-16"
        >
          {pending ? "Guardando…" : finishLabel}
        </Cta>
      </div>
    </>
  );
}

export function NoteField({
  value,
  onChange,
  placeholder,
  rows,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  rows: number;
}) {
  return (
    <textarea
      value={value}
      onChange={(e) => onChange(e.target.value)}
      rows={rows}
      maxLength={2000}
      placeholder={placeholder}
      aria-label={placeholder}
      className="block w-full resize-none rounded-lg bg-well px-4 py-3.5 text-note text-on"
    />
  );
}
