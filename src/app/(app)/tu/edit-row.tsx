"use client";

import { useId, useState, type ReactNode } from "react";

import { Cta, Field, Problem, Row } from "@/components/ui/kit";
import { Sheet } from "@/components/ui/sheet";
import { formatWeight } from "@/lib/engine";

/** "62,5" → 62.5; anything that is not a number is null. */
export function parseDecimal(raw: string): number | null {
  const text = raw.trim().replace(",", ".");
  const value = Number(text);
  return text && Number.isFinite(value) ? value : null;
}

/** A value that is typed: its row opens a sheet with the one field. */
export function EditRow({
  title,
  sub,
  value,
  initial,
  unit,
  inputMode,
  onSave,
  children,
}: {
  title: string;
  sub?: ReactNode;
  value: ReactNode;
  initial: string;
  unit?: string;
  inputMode?: "decimal" | "numeric";
  /** Resolves to the problem to show, or null once it is saved. */
  onSave: (raw: string) => Promise<string | null>;
  /** Help under the field. */
  children?: ReactNode;
}) {
  const formId = useId();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(raw: string) {
    setError(null);
    setPending(true);
    const problem = await onSave(raw);
    setPending(false);
    if (problem) setError(problem);
    else setOpen(false);
  }

  // One element: a `List` would rule a line under the closed dialog too.
  return (
    <div>
      <Row
        title={title}
        sub={sub}
        value={value}
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
      />
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={title}
        footer={
          <Cta type="submit" form={formId} disabled={pending}>
            Guardar
          </Cta>
        }
      >
        <form
          id={formId}
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void submit(String(new FormData(e.currentTarget).get("value")));
          }}
        >
          <Field
            // The attribute, not React's focus call: the dialog reads it
            // when it opens, which is after this mounts.
            ref={(el) => el?.setAttribute("autofocus", "")}
            label={unit ? `En ${unit}` : title}
            name="value"
            defaultValue={initial}
            unit={unit}
            inputMode={inputMode}
            autoComplete="off"
            onFocus={(e) => e.currentTarget.select()}
            className="num"
          />
        </form>
        {error ? <Problem>{error}</Problem> : null}
        {children}
      </Sheet>
    </div>
  );
}

/** The same row for a number that has to land between two bounds. */
export function NumberRow({
  title,
  sub,
  value,
  shown,
  unit,
  min,
  max,
  whole = false,
  onSave,
  children,
}: {
  title: string;
  sub?: ReactNode;
  value: number | null;
  /** Instead of the plain "78 kg". */
  shown?: ReactNode;
  unit: string;
  min: number;
  max: number;
  whole?: boolean;
  onSave: (value: number) => Promise<string | null>;
  children?: ReactNode;
}) {
  return (
    <EditRow
      title={title}
      sub={sub}
      value={shown ?? (value == null ? "Sin poner" : `${formatWeight(value)} ${unit}`)}
      initial={value == null ? "" : formatWeight(value)}
      unit={unit}
      inputMode={whole ? "numeric" : "decimal"}
      onSave={async (raw) => {
        const next = parseDecimal(raw);
        if (next == null || next < min || next > max) {
          return `Escribe un número entre ${formatWeight(min)} y ${formatWeight(max)}.`;
        }
        return onSave(whole ? Math.round(next) : next);
      }}
    >
      {children}
    </EditRow>
  );
}
