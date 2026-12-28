"use client";

import Link from "next/link";
import { useActionState, useState } from "react";

import { Alert, SubmitBar } from "@/components/auth/form-bits";
import { Field, linkClass } from "@/components/ui/kit";
import { requestPasswordReset, type AuthState } from "@/lib/actions/auth";

export default function RecoverPage() {
  const [state, action] = useActionState<AuthState, FormData>(
    requestPasswordReset,
    {},
  );
  // React empties an uncontrolled form once its action returns.
  const [email, setEmail] = useState("");

  return (
    <>
      <h2 className="text-head">Contraseña olvidada</h2>
      <p className="mt-2 text-note text-mut">
        Te mandamos un enlace al correo para volver a entrar.
      </p>
      <form action={action} className="mt-6 flex flex-col gap-5">
        <Field
          label="Correo"
          name="email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <Alert {...state} />
        <SubmitBar pendingLabel="Enviando…">Enviar enlace</SubmitBar>
      </form>
      <Link href="/entrar" className={linkClass("mt-4")}>
        Volver
      </Link>
    </>
  );
}
