"use client";

import { Check, LayoutList, X } from "lucide-react";
import { useRef, useState } from "react";

import { GiantFigure } from "@/components/day/giant-figure";
import { useRestTimer, useWakeLock } from "@/components/session/rest-timer";
import {
  ActionBar,
  Cta,
  CtaLink,
  List,
  Screen,
  Title,
  TopBar,
} from "@/components/ui/kit";
import { cn } from "@/lib/cn";
import { enqueueAndFlush } from "@/lib/offline/syncer";

import type { MobilityItem } from "./load-block";

/** Seconds to change sides on a hold done one side at a time. */
const SWITCH_SECONDS = 5;

/**
 * The countdown a hold needs, read off its dose: "45" + "segundos por
 * lado" is 45″, a breath to change sides, 45″. The dose is free text, so
 * anything that is not a plain number of seconds simply has no clock.
 */
function holdPhases(item: MobilityItem): Array<{ label: string; seconds: number }> {
  const seconds = /^\d+$/.test(item.dose.trim()) ? Number(item.dose) : 0;
  if (!seconds || !/segundo/i.test(item.doseUnit)) return [];
  if (!/por lado/i.test(item.doseUnit)) return [{ label: "Aguanta", seconds }];
  return [
    { label: "Primer lado", seconds },
    { label: "Cambia de lado", seconds: SWITCH_SECONDS },
    { label: "Segundo lado", seconds },
  ];
}

/** "45″ por lado", "2 × 15 por lado" — the dose in one line. */
function doseLine(item: MobilityItem): string {
  return holdPhases(item).length > 0
    ? `${item.dose}″${item.doseUnit.replace(/^segundos?/i, "")}`
    : `${item.dose} ${item.doseUnit}`;
}

/** One drill at a time, or the list to tick in any order. */
export function MobilityPlayer({
  items,
  initialCompleted,
  activation,
  performedOn,
  sound,
  vibration,
  keepAwake,
}: {
  /** The whole block, also when only its first group is shown. */
  items: MobilityItem[];
  initialCompleted: string[];
  activation: boolean;
  performedOn: string;
  sound: boolean;
  vibration: boolean;
  keepAwake: boolean;
}) {
  const [completed, setCompleted] = useState(() => new Set(initialCompleted));
  const [listing, setListing] = useState(false);

  const shown = activation
    ? items.filter((i) => i.groupName === items[0].groupName)
    : items;
  const index = shown.findIndex((i) => !completed.has(i.slug));
  const current = index === -1 ? null : shown[index];
  const next = shown.slice(index + 1).find((i) => !completed.has(i.slug));

  function toggle(slug: string) {
    const set = new Set(completed);
    if (!set.delete(slug)) set.add(slug);
    setCompleted(set);
    // The whole day travels every time, in the order of the block: the
    // activation adds to it and never replaces what was ticked before.
    void enqueueAndFlush({
      kind: "mobility_log",
      performedOn,
      completedSlugs: items.filter((i) => set.has(i.slug)).map((i) => i.slug),
      totalItems: items.length,
      loggedAt: new Date().toISOString(),
    });
  }

  /* A hold runs on the clock: tap once, keep the position, and the block
     moves on by itself when the last side is done. */
  const phases = current ? holdPhases(current) : [];
  const phaseRef = useRef(0);
  const { rest, flash, start, stop } = useRestTimer({
    sound,
    vibration,
    onExpire: () => {
      phaseRef.current += 1;
      const following = phases[phaseRef.current];
      if (following) start(following.seconds, following.label);
      else if (current) toggle(current.slug);
    },
  });
  useWakeLock(keepAwake && rest != null);

  function startHold() {
    phaseRef.current = 0;
    start(phases[0].seconds, phases[0].label);
  }

  /** Done by hand, clock or not. */
  function finishCurrent() {
    if (!current) return;
    stop();
    toggle(current.slug);
  }

  const name = activation ? "Activación" : "Movilidad";
  const dose = rest ? String(rest.left) : (current?.dose ?? "");

  return (
    <Screen kind="mobility">
      <TopBar
        title={name}
        href="/"
        right={
          <button
            type="button"
            aria-label={listing ? "Cerrar la lista" : "Ver la lista"}
            onClick={() => {
              stop();
              setListing((v) => !v);
            }}
            className="-mr-3 flex h-12 w-12 flex-none items-center justify-center"
          >
            {listing ? (
              <X aria-hidden size={26} strokeWidth={2.5} />
            ) : (
              <LayoutList aria-hidden size={24} strokeWidth={2.5} />
            )}
          </button>
        }
      />

      {listing ? (
        <div className="column above-nav pt-2">
          <List>
            {shown.map((item) => {
              const done = completed.has(item.slug);
              return (
                <button
                  key={item.id}
                  type="button"
                  role="checkbox"
                  aria-checked={done}
                  onClick={() => toggle(item.slug)}
                  className="flex min-h-15 w-full items-center gap-3.5 py-2.5 text-left"
                >
                  <span
                    aria-hidden
                    className={cn(
                      "flex h-8 w-8 flex-none items-center justify-center rounded-full",
                      done
                        ? "bg-cta text-on-cta"
                        : "inset-ring-[2.5px] inset-ring-fig",
                    )}
                  >
                    {done ? <Check size={18} strokeWidth={3.5} /> : null}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-name">{item.name}</span>
                    <span className="num block text-note text-mut">
                      {doseLine(item)}
                    </span>
                  </span>
                </button>
              );
            })}
          </List>
        </div>
      ) : (
        <>
          {/* While a hold runs the page turns inside out: seen from the
              floor, that says the clock is going. */}
          <div
            className={cn(
              "flex flex-1 flex-col bg-field text-on",
              rest && "k-inverse",
            )}
          >
            <div className="column flex flex-1 flex-col pb-4">
              <div
                role="img"
                aria-label={`${shown.filter((i) => completed.has(i.slug)).length} de ${shown.length} hechos`}
                className="flex gap-1.5 pt-4"
              >
                {shown.map((item) => (
                  <span
                    key={item.id}
                    className={cn(
                      "h-2 flex-1 rounded-full",
                      completed.has(item.slug) ? "bg-fig" : "bg-well",
                    )}
                  />
                ))}
              </div>

              {current ? (
                <>
                  <Title>{current.name}</Title>
                  <div className="@container my-auto py-6">
                    <GiantFigure
                      value={dose}
                      unit={phases.length > 0 ? "s" : undefined}
                      maxPx={176}
                      reservePx={phases.length > 0 ? 70 : 0}
                    />
                    <p className="mt-3 text-lead">
                      {rest
                        ? rest.label
                        : phases.length > 0
                          ? current.doseUnit.replace(/^segundos?\s*/i, "")
                          : current.doseUnit}
                    </p>
                  </div>
                  <p className="text-name">{current.note}</p>
                  <p className="mt-2 min-h-6 text-note text-mut">
                    {next ? `Después, ${next.name}` : "Es el último"}
                  </p>
                </>
              ) : (
                <Title under={`${shown.length} ejercicios, apuntados hoy.`}>
                  {name} hecha
                </Title>
              )}
            </div>
          </div>

          <ActionBar>
            {!current ? (
              <CtaLink href="/">
                {activation ? "Empezar fuerza" : "Volver al día"}
              </CtaLink>
            ) : phases.length > 0 && !rest ? (
              <>
                <Cta tone="quiet" onClick={finishCurrent}>
                  Hecho
                </Cta>
                <Cta onClick={startHold}>
                  Empezar <span className="num">{current.dose}″</span>
                </Cta>
              </>
            ) : (
              <Cta onClick={finishCurrent}>Hecho</Cta>
            )}
          </ActionBar>
          {flash ? (
            <div
              aria-hidden
              className="animate-flash pointer-events-none fixed inset-0 z-30 bg-fig"
            />
          ) : null}
        </>
      )}
    </Screen>
  );
}
