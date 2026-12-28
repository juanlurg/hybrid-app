"use client";

import { Check } from "lucide-react";
import { useActionState, useState } from "react";

import { Alert, SubmitBar } from "@/components/auth/form-bits";
import { Field, List, Note, Screen, Section, TopBar } from "@/components/ui/kit";
import {
  completeOnboarding,
  type OnboardingState,
} from "@/lib/actions/onboarding";
import { cn } from "@/lib/cn";
import { addDays, formatDayFull, startOfWeek, type IsoDate } from "@/lib/domain/calendar";

export interface TemplateOption {
  slug: string;
  name: string;
  goal: string;
  /** From the first Monday to the race: the start date is what moves it. */
  raceInDays: number | null;
}

/** "lunes 28 de diciembre" */
const inProse = (iso: IsoDate) => formatDayFull(iso).toLowerCase().replace(",", "");

export function OnboardingForm({
  templates,
  defaultStart,
}: {
  templates: TemplateOption[];
  defaultStart: string;
}) {
  const [state, action] = useActionState<OnboardingState, FormData>(
    completeOnboarding,
    {},
  );
  // Controlled, because React empties a form once its action returns and an
  // error here must not cost what was typed.
  const [plan, setPlan] = useState(templates[0]?.slug ?? "");
  const [startsOn, setStartsOn] = useState(defaultStart);
  const [lthr, setLthr] = useState("");
  const [bodyWeight, setBodyWeight] = useState("");
  const monday = startsOn ? startOfWeek(startsOn) : null;
  const raceInDays = templates.find((t) => t.slug === plan)?.raceInDays;

  return (
    // Its own height, not a share of the body's: a taller page keeps its ground.
    <Screen className="min-h-dvh flex-none">
      <TopBar title="Monta tu plan" />
      <form action={action} className="flex-1 pb-6">
        {/* Buttons and not radios: the reset after an action unticks a radio
            and the form would quietly send the other plan. */}
        <input type="hidden" name="template" value={plan} />
        <Section title="Qué plan">
          <List>
            {templates.map((t) => (
              <button
                key={t.slug}
                type="button"
                aria-pressed={plan === t.slug}
                onClick={() => setPlan(t.slug)}
                className="flex min-h-15 w-full items-center gap-4 py-3 text-left"
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-name">{t.name}</span>
                  <span className="mt-0.5 block text-note text-mut">{t.goal}</span>
                </span>
                <span
                  className={cn(
                    "flex h-8 w-8 flex-none items-center justify-center rounded-full",
                    plan === t.slug
                      ? "bg-cta text-on-cta"
                      : "inset-ring-2 inset-ring-mut",
                  )}
                >
                  {plan === t.slug ? (
                    <Check aria-hidden size={19} strokeWidth={3.5} />
                  ) : null}
                </span>
              </button>
            ))}
          </List>
        </Section>

        <Section title="Cuándo empiezas">
          <Field
            label="Primera semana"
            name="starts_on"
            type="date"
            value={startsOn}
            onChange={(e) => setStartsOn(e.target.value)}
            required
            hint={
              monday
                ? `Empieza el ${inProse(monday)}.${
                    raceInDays == null
                      ? ""
                      : ` La carrera cae el ${inProse(addDays(monday, raceInDays))}: si la tuya es otro día, mueve el inicio.`
                  }`
                : "Siempre empieza en lunes."
            }
          />
        </Section>

        <Section title="Sobre ti">
          <div className="flex flex-col gap-5">
            <Field
              label="Pulso umbral"
              name="lthr"
              type="number"
              inputMode="numeric"
              min={100}
              max={230}
              unit="ppm"
              value={lthr}
              onChange={(e) => setLthr(e.target.value)}
              hint="Si no lo sabes, déjalo vacío. El plan trae una prueba para medirlo."
            />
            <Field
              label="Peso corporal"
              name="body_weight_kg"
              type="text"
              inputMode="decimal"
              unit="kg"
              value={bodyWeight}
              onChange={(e) => setBodyWeight(e.target.value)}
              hint="Opcional"
            />
          </div>
        </Section>

        <div className="column">
          <Note title="Los primeros pesos son provisionales">
            Salen de unas RM orientativas. Pon las tuyas en Tú antes de tu
            primera sesión de fuerza.
          </Note>
          <div className="mt-5">
            <Alert error={state.error} />
            <SubmitBar pendingLabel="Montando el plan…">Empezar</SubmitBar>
          </div>
        </div>
      </form>
    </Screen>
  );
}
