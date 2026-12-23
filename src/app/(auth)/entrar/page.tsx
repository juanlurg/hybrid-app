"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useActionState } from "react";

import { signIn, type AuthState } from "@/lib/actions/auth";
import { Alert, Field, SubmitBar } from "@/components/auth/form-bits";

function SignInForm() {
  const params = useSearchParams();
  const next = params.get("next") ?? "/";
  const [state, action] = useActionState<AuthState, FormData>(signIn, {});

  return (
    <div>
      <h1 className="text-[34px] leading-[1.1] font-extrabold tracking-[-0.02em]">
        Entrar
      </h1>
      <p className="mt-1.5 text-[14px] leading-[1.45] font-medium text-body">
        El motor calcula el peso de cada sesión. Tú solo levantas.
      </p>

      <form action={action} className="mt-7 flex flex-col gap-4">
        <input type="hidden" name="next" value={next} />
        <Field
          label="Correo"
          name="email"
          type="email"
          autoComplete="email"
          required
        />
        <Field
          label="Contraseña"
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
        {state.error ? <Alert tone="error">{state.error}</Alert> : null}
        <SubmitBar pendingLabel="Entrando…">Entrar</SubmitBar>
      </form>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4">
        <Link href="/registro" className="inline-flex min-h-11 items-center text-[14px] font-bold text-clay">
          Crear cuenta
        </Link>
        <Link href="/recuperar" className="inline-flex min-h-11 items-center text-[14px] font-semibold text-mid">
          He olvidado la contraseña
        </Link>
      </div>
    </div>
  );
}

export default function SignInPage() {
  return (
    <Suspense fallback={null}>
      <SignInForm />
    </Suspense>
  );
}
