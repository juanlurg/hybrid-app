"use client";

import { useFormStatus } from "react-dom";

import { ctaClass, Problem } from "@/components/ui/kit";

/** The one submit of a form, waiting while its action runs. */
export function SubmitBar({
  children,
  pendingLabel,
}: {
  children: string;
  pendingLabel: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={`${ctaClass()} w-full`}>
      {pending ? pendingLabel : children}
    </button>
  );
}

/** What the action answered: a problem, or what happens next. */
export function Alert({ error, notice }: { error?: string; notice?: string }) {
  if (error) return <Problem>{error}</Problem>;
  if (!notice) return null;
  return (
    <p role="status" className="py-2 text-note font-bold">
      {notice}
    </p>
  );
}
