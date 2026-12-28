"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useActionState, useState } from "react";

import { Alert, SubmitBar } from "@/components/auth/form-bits";
import { Field, linkClass } from "@/components/ui/kit";
import { signIn, type AuthState } from "@/lib/actions/auth";

function SignInForm() {
  const params = useSearchParams();
  const next = params.get("next") ?? "/";
  const [state, action] = useActionState<AuthState, FormData>(
    signIn,
    // Where /auth/callback sends a link that expired or was already used.
    params.get("error") ? { error: "Ese enlace ya no vale. Pide otro." } : {},
  );
  // React empties an uncontrolled form once its action returns: a wrong
  // password must not cost the address too.
  const [email, setEmail] = useState("");

  return (
    <>
      <h2 className="text-head">Entrar</h2>
      <form action={action} className="mt-6 flex flex-col gap-5">
        <input type="hidden" name="next" value={next} />
        <Field
          label="Correo"
          name="email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <Field
          label="Contraseña"
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
        <Alert {...state} />
        <SubmitBar pendingLabel="Entrando…">Entrar</SubmitBar>
      </form>
      <div className="mt-4 flex flex-wrap justify-between gap-x-5">
        <Link href="/registro" className={linkClass()}>
          Crear cuenta
        </Link>
        <Link href="/recuperar" className={linkClass()}>
          He olvidado la contraseña
        </Link>
      </div>
    </>
  );
}

export default function SignInPage() {
  return (
    <Suspense fallback={null}>
      <SignInForm />
    </Suspense>
  );
}
