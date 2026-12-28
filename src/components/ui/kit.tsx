/**
 * The Bloques kit. A screen stands on one field (`Screen kind`), and
 * everything on it reads its colours from that field: `text-on`, `text-mut`,
 * `bg-well`, `text-fig`, `bg-cta`. Nothing here knows which kind of day it
 * is, and nothing floats: no cards, no shadows, no borders around boxes.
 */

import { ChevronDown, ChevronLeft, ChevronRight, Minus, Plus } from "lucide-react";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

import { cn } from "@/lib/cn";
import type { SessionGroup } from "@/lib/domain/plan";

export type Kind = SessionGroup | "paper";

/* ── the page ────────────────────────────────────────────────── */

/** Every app screen. The shell and its tab bar take this field's colours. */
export function Screen({
  kind = "paper",
  children,
  className,
}: {
  kind?: Kind;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "screen flex flex-1 flex-col bg-field text-on",
        `k-${kind}`,
        className,
      )}
    >
      {children}
    </div>
  );
}

/**
 * The ink band on top of a screen that is not a day: its title, and the way
 * back when it was pushed from another one.
 */
export function TopBar({
  title,
  href,
  right,
}: {
  title: string;
  /** Where back goes. Absent on a destination of its own. */
  href?: string;
  right?: ReactNode;
}) {
  return (
    <header className="k-ink sticky top-0 z-20 bg-field pt-[env(safe-area-inset-top)] text-on">
      <div className="mx-auto flex h-15 w-full max-w-[600px] items-center gap-1 pr-[22px] pl-2">
        {href ? (
          <Link
            href={href}
            aria-label="Volver"
            className="flex h-12 w-12 flex-none items-center justify-center"
          >
            <ChevronLeft aria-hidden size={26} strokeWidth={2.5} />
          </Link>
        ) : (
          <span className="w-2.5" />
        )}
        <h1 className="min-w-0 flex-1 truncate text-lead">{title}</h1>
        {right}
      </div>
    </header>
  );
}

/** The date over the title, the title as large as the day deserves. */
export function Title({
  over,
  children,
  under,
}: {
  over?: ReactNode;
  children: ReactNode;
  under?: ReactNode;
}) {
  return (
    <header className="pt-5">
      {over ? <p className="text-note font-semibold text-mut">{over}</p> : null}
      <h1 className="mt-1.5 text-title text-balance text-fig [@media(max-height:700px)]:text-[50px]">
        {children}
      </h1>
      {under ? <p className="mt-3 text-note text-mut">{under}</p> : null}
    </header>
  );
}

/** A full-bleed stretch of a screen, on its own field when it has a kind. */
export function Section({
  kind,
  title,
  right,
  children,
  className,
  id,
}: {
  kind?: Kind;
  title?: ReactNode;
  right?: ReactNode;
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <section
      id={id}
      className={cn("scroll-mt-16 bg-field py-7 text-on", kind && `k-${kind}`, className)}
    >
      <div className="column">
        {title ? (
          <div className="mb-3 flex items-baseline justify-between gap-3">
            <h2 className="text-head text-fig">{title}</h2>
            {right ? (
              <span className="num flex-none text-note font-semibold text-mut">
                {right}
              </span>
            ) : null}
          </div>
        ) : null}
        {children}
      </div>
    </section>
  );
}

/* ── rows ────────────────────────────────────────────────────── */

/** Rows parted by a hairline of the field. */
export function List({ children, className }: ComponentProps<"div">) {
  return (
    <div className={cn("divide-y-2 divide-line", className)}>{children}</div>
  );
}

/**
 * The one row: a name with a line under it, a value at the right. With
 * `href` or `onClick` the whole row is the target and shows a chevron.
 */
export function Row({
  title,
  sub,
  value,
  lead,
  href,
  onClick,
  chevron = true,
  className,
}: {
  title: ReactNode;
  sub?: ReactNode;
  /** A short value, or a control (toggle, stepper) on a row without a tap. */
  value?: ReactNode;
  /** A mark before the name. */
  lead?: ReactNode;
  href?: string;
  onClick?: () => void;
  chevron?: boolean;
  className?: string;
}) {
  const taps = Boolean(href || onClick);
  const body = (
    <>
      {lead}
      <span className="min-w-0 flex-1">
        <span className="block text-name">{title}</span>
        {sub ? (
          <span className="mt-0.5 block text-note text-mut">{sub}</span>
        ) : null}
      </span>
      {value != null ? (
        <span className="num flex-none text-right text-note font-semibold text-mut">
          {value}
        </span>
      ) : null}
      {taps && chevron ? (
        <ChevronRight aria-hidden size={20} strokeWidth={2.5} className="-mr-1 flex-none text-mut" />
      ) : null}
    </>
  );
  const classes = cn(
    "flex min-h-15 w-full items-center gap-3 py-2.5 text-left",
    className,
  );
  if (href) {
    return (
      <Link href={href} className={classes}>
        {body}
      </Link>
    );
  }
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={classes}>
        {body}
      </button>
    );
  }
  return <div className={classes}>{body}</div>;
}

/** Something folded behind its own row. `details` keeps the body mounted. */
export function Fold({
  title,
  sub,
  children,
  className,
}: {
  title: ReactNode;
  sub?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <details className={cn("group/fold", className)}>
      <summary className="flex min-h-15 cursor-pointer list-none items-center gap-3 py-2.5 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">
          <span className="block text-name">{title}</span>
          {sub ? (
            <span className="mt-0.5 block text-note text-mut">{sub}</span>
          ) : null}
        </span>
        <ChevronDown
          aria-hidden
          size={22}
          strokeWidth={2.5}
          className="flex-none text-mut transition-transform group-open/fold:rotate-180"
        />
      </summary>
      <div className="pb-4">{children}</div>
    </details>
  );
}

/* ── numbers ─────────────────────────────────────────────────── */

/**
 * Font size for a figure that has to fit its box at any length. The box is
 * an `@container`; the size shrinks with the characters, so "112,5" sits
 * where "70" does instead of truncating or overlapping. `reservePx` is what
 * shares the box: the unit and its gap.
 */
export function fitFontSize(text: string, maxPx: number, reservePx: number) {
  // ~0.55 em per digit at -0.055em tracking.
  const ems = 0.56 * Math.max(1, text.length);
  return {
    fontSize: `min(${maxPx}px, calc((100cqw - ${reservePx}px) / ${ems.toFixed(2)}))`,
  };
}

/** A figure and its unit on one line. */
export function Figure({
  value,
  unit,
  className,
}: {
  value: ReactNode;
  unit?: string;
  className?: string;
}) {
  return (
    <span className={cn("num text-figure whitespace-nowrap text-fig", className)}>
      {value}
      {unit ? (
        <span className="ml-[0.22em] text-[0.42em] font-bold tracking-normal">
          {unit}
        </span>
      ) : null}
    </span>
  );
}

/* ── controls ────────────────────────────────────────────────── */

export function Chip({
  active,
  className,
  ...rest
}: ComponentProps<"button"> & { active?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={cn(
        "flex min-h-11 min-w-12 flex-none items-center justify-center rounded-md px-4 text-note font-bold whitespace-nowrap disabled:opacity-40",
        active ? "bg-cta text-on-cta" : "bg-well text-on",
        className,
      )}
      {...rest}
    />
  );
}

/** One value out of a few, all in sight. */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  className,
}: {
  value: T;
  options: ReadonlyArray<{ value: T; label: string }>;
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <div className={cn("flex gap-1 rounded-md bg-well p-1", className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "h-10 min-w-0 flex-auto truncate rounded-sm px-2.5 text-note leading-none font-bold",
            value === o.value ? "bg-cta text-on-cta" : "text-on",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Stepper({
  value,
  onDecrement,
  onIncrement,
  label,
}: {
  value: ReactNode;
  onDecrement: () => void;
  onIncrement: () => void;
  /** What it moves, for the screen reader: "series", "el paso de polea". */
  label: string;
}) {
  const button =
    "flex h-11 w-11 flex-none items-center justify-center rounded-md bg-well text-on";
  return (
    <div className="flex flex-none items-center gap-1">
      <button
        type="button"
        aria-label={`Bajar ${label}`}
        onClick={onDecrement}
        className={button}
      >
        <Minus aria-hidden size={18} strokeWidth={2.75} />
      </button>
      <span className="num min-w-16 text-center text-name whitespace-nowrap text-on">
        {value}
      </span>
      <button
        type="button"
        aria-label={`Subir ${label}`}
        onClick={onIncrement}
        className={button}
      >
        <Plus aria-hidden size={18} strokeWidth={2.75} />
      </button>
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn(
        // The pill is 34px tall; the target around it is 44.
        "relative h-[34px] w-[58px] flex-none rounded-full after:absolute after:inset-x-0 after:-inset-y-[5px]",
        checked ? "bg-cta" : "bg-well inset-ring-2 inset-ring-mut",
      )}
    >
      <span
        className={cn(
          "absolute top-1.5 h-[22px] w-[22px] rounded-full transition-[left] duration-150",
          checked ? "left-[30px] bg-on-cta" : "left-1.5 bg-mut",
        )}
      />
    </button>
  );
}

/** A labelled input. `inputMode="decimal"` for anything with a comma. */
export function Field({
  label,
  hint,
  unit,
  className,
  ...rest
}: ComponentProps<"input"> & { label: string; hint?: ReactNode; unit?: string }) {
  return (
    <label className="block">
      <span className="block text-note font-semibold text-mut">{label}</span>
      <span className="relative mt-1.5 block">
        <input
          className={cn(
            "h-14 w-full rounded-lg bg-well px-4 text-name text-on",
            unit && "pr-16",
            className,
          )}
          {...rest}
        />
        {unit ? (
          <span className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-note font-semibold text-mut">
            {unit}
          </span>
        ) : null}
      </span>
      {hint ? (
        <span className="mt-1.5 block text-small text-mut">{hint}</span>
      ) : null}
    </label>
  );
}

/* ── actions ─────────────────────────────────────────────────── */

type Tone = "main" | "quiet";

/** The action. `quiet` is the one beside it, never a second main. */
export function ctaClass(tone: Tone = "main") {
  return cn(
    "flex min-h-16 items-center justify-center gap-2.5 rounded-xl text-center font-extrabold tracking-[-0.01em] active:scale-[0.98] active:opacity-100 disabled:opacity-40",
    tone === "main"
      ? "flex-1 bg-cta px-5 text-[22px] leading-tight text-on-cta"
      : "flex-none bg-well px-5 text-[18px] leading-tight text-on",
  );
}

export function Cta({
  tone,
  className,
  ...rest
}: ComponentProps<"button"> & { tone?: Tone }) {
  return (
    <button type="button" className={cn(ctaClass(tone), className)} {...rest} />
  );
}

export function CtaLink({
  tone,
  className,
  ...rest
}: ComponentProps<typeof Link> & { tone?: Tone }) {
  return <Link className={cn(ctaClass(tone), className)} {...rest} />;
}

/** Holds the screen's action above the tab bar while the page scrolls. */
export function ActionBar({ children, className }: ComponentProps<"div">) {
  return (
    <div className="sticky bottom-(--nav) z-10 mt-auto mb-(--nav) border-t-2 border-line bg-field pt-2 pb-2 md:bottom-0 md:mb-0 md:pb-6">
      <div className={cn("mx-auto flex w-full max-w-[600px] gap-2.5 px-[22px]", className)}>
        {children}
      </div>
    </div>
  );
}

/** An action in the run of the text: underlined, with a full-height target. */
export function linkClass(className?: string) {
  return cn(
    "inline-flex min-h-11 items-center gap-1.5 text-note font-bold underline decoration-2 underline-offset-4 disabled:opacity-40",
    className,
  );
}

/* ── notes ───────────────────────────────────────────────────── */

/** One thing the athlete should know here, ruled above and below. */
export function Note({
  title,
  children,
  action,
  className,
}: {
  title: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex items-center justify-between gap-3 border-y-[3px] border-on py-3",
        className,
      )}
    >
      <div className="min-w-0 flex-1">
        <p className="text-name">{title}</p>
        {children ? <div className="mt-0.5 text-note text-mut">{children}</div> : null}
      </div>
      {action}
    </div>
  );
}

/** Something went wrong, in the field's own alert ink. */
export function Problem({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="py-2 text-note font-bold text-alert">
      {children}
    </p>
  );
}
