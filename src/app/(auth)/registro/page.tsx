"use client";

import Link from "next/link";
import { useActionState, useState } from "react";

import { Alert, SubmitBar } from "@/components/auth/form-bits";
import { Field, linkClass } from "@/components/ui/kit";
import { signUp, type AuthState } from "@/lib/actions/auth";

export default function SignUpPage() {
  const [state, action] = useActionState<AuthState, FormData>(signUp, {});
  // React empties an uncontrolled form once its action returns.
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");

  return (
    <>
      <h2 className="text-head">Crear cuenta</h2>
      <form action={action} className="mt-6 flex flex-col gap-5">
        <Field
          label="Nombre"
          name="display_name"
          autoComplete="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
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
          autoComplete="new-password"
          minLength={8}
          required
          hint="8 caracteres o más"
        />
        <Alert {...state} />
        <SubmitBar pendingLabel="Creando…">Crear cuenta</SubmitBar>
      </form>
      <Link href="/entrar" className={linkClass("mt-4")}>
        Ya tengo cuenta
      </Link>
    </>
  );
}
