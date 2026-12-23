"use client";

import { Check } from "lucide-react";
import { useActionState, useState } from "react";

import {
  completeOnboarding,
  type OnboardingState,
} from "@/lib/actions/onboarding";
import { Alert, Field, SubmitBar } from "@/components/auth/form-bits";
import { cn } from "@/lib/cn";

export interface TemplateOption {
  slug: string;
  name: string;
  goal: string;
  summary: string;
}

export function OnboardingForm({
  templates,
  defaultName,
  defaultStart,
}: {
  templates: TemplateOption[];
  defaultName: string;
  defaultStart: string;
}) {
  const [state, action] = useActionState<OnboardingState, FormData>(
    completeOnboarding,
    {},
  );
  const [selected, setSelected] = useState(templates[0]?.slug ?? "");

  return (
    <div className="flex min-h-dvh flex-col bg-bg">
      <header className="flex-none px-5 pt-6 pb-2">
        <div className="mx-auto w-full max-w-xl">
          <div className="text-[17px] leading-none font-extrabold tracking-[-0.01em]">
            Bloques
          </div>
          <h1 className="mt-5 text-[32px] leading-[1.1] font-extrabold tracking-[-0.02em]">
            Monta tu temporada
          </h1>
          <p className="mt-1.5 text-[14px] leading-[1.45] font-medium text-body">
            Elige el plan de partida y cuándo empieza. Los pesos los calcula
            el motor, y todo se puede cambiar después.
          </p>
        </div>
      </header>

      <form action={action} className="mx-auto w-full max-w-xl flex-1 px-5 py-7">
        <input type="hidden" name="template" value={selected} />

        <div className="text-[17px] leading-tight font-extrabold tracking-[-0.01em]">
          Plan de partida
        </div>
        <div className="mt-3 flex flex-col gap-2.5">
          {templates.map((t) => (
            <button
              key={t.slug}
              type="button"
              aria-pressed={selected === t.slug}
              onClick={() => setSelected(t.slug)}
              className={cn(
                "rounded-2xl bg-surface px-4 py-4 text-left shadow-card",
                selected === t.slug &&
                  "bg-clay-soft shadow-[inset_0_0_0_2px_var(--clay-line)]",
              )}
            >
              <div className="flex items-center gap-3">
                <span className="flex-1 text-[15px] leading-[1.25] font-bold">
                  {t.name}
                </span>
                <span
                  className={cn(
                    "flex h-6 w-6 flex-none items-center justify-center rounded-full",
                    selected === t.slug
                      ? "bg-strength text-on-strength"
                      : "shadow-[inset_0_0_0_2px_var(--hairline)]",
                  )}
                >
                  {selected === t.slug ? (
                    <Check aria-hidden size={14} strokeWidth={3} />
                  ) : null}
                </span>
              </div>
              <p className="mt-1.5 text-[13px] leading-[1.45] font-medium text-mid">
                {t.goal}
              </p>
            </button>
          ))}
        </div>

        <div className="mt-7 flex flex-col gap-4">
          <Field
            label="Nombre"
            name="display_name"
            defaultValue={defaultName}
            autoComplete="name"
          />
          <Field
            label="Primer lunes del plan"
            name="starts_on"
            type="date"
            defaultValue={defaultStart}
            required
            hint="El plan se desplaza en bloque; la estructura no cambia."
          />
          <div className="grid grid-cols-2 gap-3">
            <Field
              label="LTHR"
              name="lthr"
              type="number"
              min={100}
              max={230}
              placeholder="168"
              hint="Tu pulso umbral. Si no lo sabes, déjalo vacío: el plan trae un test."
            />
            <Field
              label="Peso corporal"
              name="body_weight_kg"
              type="text"
              inputMode="decimal"
              placeholder="80"
              hint="kg"
            />
          </div>
        </div>

        {state.error ? (
          <div className="mt-5">
            <Alert tone="error">{state.error}</Alert>
          </div>
        ) : null}

        <div className="mt-7">
          <SubmitBar pendingLabel="Montando el plan…">Empezar</SubmitBar>
        </div>

        <p className="mt-5 text-[12.5px] leading-[1.5] font-medium text-mid">
          Las RM de partida vienen del plan y son una estimación. Corrígelas en
          Plan → Tus RM antes de la primera sesión pesada: son lo que el motor
          usa para calcular cada peso.
        </p>
      </form>
    </div>
  );
}
