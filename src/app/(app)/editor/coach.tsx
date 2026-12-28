"use client";

import { Check } from "lucide-react";
import { useState } from "react";

import { Cta, List, Note, Problem, linkClass } from "@/components/ui/kit";
import { Sheet } from "@/components/ui/sheet";
import {
  applyProposal,
  discardProposal,
  proposeChanges,
  undoProposal,
  type ProposalView,
} from "@/lib/actions/ai";
import { cn } from "@/lib/cn";

import { useSave } from "./use-save";

export interface CoachView {
  hasKey: boolean;
  /** Proposals asked for here are always about the phase being lived. */
  currentPhase: string;
  isCurrentPhase: boolean;
  threadId: string | null;
  proposal: ProposalView | null;
  /** Set when the proposal is about a phase other than the one on screen. */
  proposalPhase: string | null;
  applied: { id: string; count: number } | null;
}

const changes = (n: number) => (n === 1 ? "1 cambio" : `${n} cambios`);

export const appliedLabel = (n: number) =>
  n === 1 ? "1 cambio aplicado" : `${n} cambios aplicados`;

/** A proposal waits at the top of the week, whoever wrote it. */
export function CoachNote({
  coach,
  onOpen,
}: {
  coach: CoachView;
  onOpen: () => void;
}) {
  const { proposal, proposalPhase } = coach;
  if (!proposal || proposal.changes.length === 0) return null;
  return (
    <Note
      className="mt-3"
      title={`Tu entrenador propone ${changes(proposal.changes.length)}`}
      action={
        <button type="button" onClick={onOpen} className={linkClass("flex-none px-1")}>
          Ver
        </button>
      }
    >
      {proposalPhase ? `Para la fase ${proposalPhase}` : null}
    </Note>
  );
}

/**
 * The coach proposes, the athlete ticks. A proposal is a list of changes,
 * each one off with a tap; what the plan's rules left out says why.
 */
export function CoachSheet({
  open,
  onClose,
  coach,
  onApplied,
}: {
  open: boolean;
  onClose: () => void;
  coach: CoachView;
  onApplied: (proposalId: string, count: number) => void;
}) {
  const { proposal, applied } = coach;
  const { save, pending, error } = useSave();
  const [draft, setDraft] = useState("");
  const [asking, setAsking] = useState(false);
  // Everything comes ticked; a new proposal starts over.
  const [off, setOff] = useState<{ id?: string; indices: number[] }>({ indices: [] });
  const unticked = off.id === proposal?.id ? off.indices : [];
  const accepted = (proposal?.changes ?? [])
    .map((_, i) => i)
    .filter((i) => !unticked.includes(i));

  function ask() {
    const question = draft.trim();
    if (!question || pending) return;
    setAsking(true);
    save(
      async () => {
        try {
          const res = await proposeChanges(question, coach.threadId ?? undefined);
          // One proposal waits at a time.
          if (res.ok && proposal) await discardProposal(proposal.id);
          return res;
        } finally {
          setAsking(false);
        }
      },
      () => setDraft(""),
    );
  }


  const canAsk = coach.hasKey && coach.isCurrentPhase;

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Tu entrenador"
      footer={
        proposal && proposal.changes.length > 0 ? (
          <>
            <Cta
              disabled={pending || accepted.length === 0}
              onClick={() =>
                save(
                  () => applyProposal(proposal.id, accepted),
                  (res) => onApplied(proposal.id, res.applied ?? 0),
                )
              }
            >
              {accepted.length === 0
                ? "Nada marcado"
                : `Aplicar ${changes(accepted.length)}`}
            </Cta>
            <Cta
              tone="quiet"
              disabled={pending}
              onClick={() => save(() => discardProposal(proposal.id), onClose)}
            >
              Descartar
            </Cta>
          </>
        ) : canAsk ? (
          <Cta disabled={pending || !draft.trim()} onClick={ask}>
            Pedir cambios
          </Cta>
        ) : undefined
      }
    >
      {proposal && !asking ? (
        <>
          {coach.proposalPhase ? (
            <p className="mb-2 text-name">Para la fase {coach.proposalPhase}</p>
          ) : null}
          <p className="text-note text-mut">«{proposal.question}»</p>
          <p className="mt-2 text-note">{proposal.rationale}</p>
          <List className="mt-3">
            {proposal.changes.map((c, i) => {
              const on = !unticked.includes(i);
              return (
                <button
                  key={i}
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  onClick={() =>
                    setOff({
                      id: proposal.id,
                      indices: on
                        ? [...unticked, i]
                        : unticked.filter((j) => j !== i),
                    })
                  }
                  className="flex w-full items-start gap-3 py-3 text-left"
                >
                  <span
                    className={cn(
                      "mt-0.5 flex h-7 w-7 flex-none items-center justify-center rounded-sm",
                      on ? "bg-cta text-on-cta" : "inset-ring-2 inset-ring-mut",
                    )}
                  >
                    {on ? <Check aria-hidden size={18} strokeWidth={3.5} /> : null}
                  </span>
                  <span className={cn("min-w-0 flex-1", !on && "text-mut")}>
                    <span className="block text-name">{c.title}</span>
                    {c.from || c.to ? (
                      <span className="num mt-0.5 block text-note">
                        {c.from ? <s className="text-mut">{c.from}</s> : null}
                        {c.from && c.to ? " → " : null}
                        {c.to ? <b>{c.to}</b> : null}
                      </span>
                    ) : null}
                    {c.why ? (
                      <span className="mt-0.5 block text-note text-mut">{c.why}</span>
                    ) : null}
                  </span>
                </button>
              );
            })}
          </List>
          {proposal.dropped.length > 0 ? (
            <section className="mt-5">
              <h3 className="text-name">No se puede</h3>
              <ul>
                {proposal.dropped.map((d, i) => (
                  <li key={i} className="mt-2 text-note text-mut">
                    <s>{d.op.title}</s>
                    {/* After the colon the rules explain the mechanism. */}
                    <span className="block text-on first-letter:uppercase">
                      {d.reason.split(":")[0]}.
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      ) : null}

      {applied && !asking ? (
        <div className="flex items-center justify-between gap-3">
          <p className="min-w-0 flex-1 text-note text-mut">
            <span className="block text-name text-on">
              {appliedLabel(applied.count)}
            </span>
            Deshacer deja el plan como antes, también lo que hayas cambiado tú después.
          </p>
          <button
            type="button"
            disabled={pending}
            onClick={() => save(() => undoProposal(applied.id))}
            className={linkClass("flex-none px-1")}
          >
            Deshacer
          </button>
        </div>
      ) : null}

      {asking ? (
        <p role="status" className="py-6 text-name">
          <span className="animate-pulse-block mr-2.5 inline-block h-3 w-3 rounded-full bg-cta" />
          Leyendo tu plan. Puede tardar un minuto.
        </p>
      ) : canAsk ? (
        <label className={cn("block", (proposal || applied) && "mt-6")}>
          <span className="block text-note font-semibold text-mut">
            {proposal ? "O pídelo de otra forma" : "¿Qué quieres cambiar?"}
          </span>
          <textarea
            rows={3}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Los miércoles solo tengo 45 minutos"
            className="mt-1.5 block w-full resize-none rounded-lg bg-well px-4 py-3 text-name text-on"
          />
          <span className="mt-1.5 block text-small text-mut">
            Propone una IA y decides tú. Nunca toca tus RM.
          </span>
        </label>
      ) : coach.hasKey ? (
        <p className={cn("text-note text-mut", (proposal || applied) && "mt-6")}>
          Solo propone cambios en la fase de ahora, {coach.currentPhase}.
        </p>
      ) : null}
      {proposal && proposal.changes.length > 0 && canAsk && !asking && draft.trim() ? (
        <button type="button" disabled={pending} onClick={ask} className={linkClass()}>
          Pedir cambios
        </button>
      ) : null}
      {error ? <Problem>{error}</Problem> : null}
    </Sheet>
  );
}
