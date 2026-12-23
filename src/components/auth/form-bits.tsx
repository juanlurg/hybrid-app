"use client";

import { useFormStatus } from "react-dom";
import type { ComponentProps } from "react";

import { cn } from "@/lib/cn";

export function Field({
  label,
  hint,
  className,
  ...rest
}: ComponentProps<"input"> & { label: string; hint?: string }) {
  return (
    <label className="block">
      <span className="block text-[13px] leading-none font-bold text-body">
        {label}
      </span>
      <input
        className={cn(
          "mt-2 h-14 w-full rounded-lg bg-surface px-4 text-[16px] font-semibold text-ink shadow-raised",
          className,
        )}
        {...rest}
      />
      {hint ? (
        <span className="mt-2 block text-[12.5px] leading-[1.4] font-medium text-mid">
          {hint}
        </span>
      ) : null}
    </label>
  );
}

export function SubmitBar({
  children,
  pendingLabel = "…",
}: {
  children: string;
  pendingLabel?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="flex h-14 w-full items-center justify-center rounded-xl bg-strength text-[16px] leading-none font-bold text-on-strength shadow-cta active:opacity-85 disabled:opacity-50"
    >
      {pending ? pendingLabel : children}
    </button>
  );
}

export function Alert({
  tone,
  children,
}: {
  tone: "error" | "notice";
  children: string;
}) {
  return (
    <div
      className={cn(
        "rounded-lg px-3.5 py-3 text-[13px] leading-[1.45] font-semibold",
        tone === "error" ? "bg-fail-soft text-fail" : "bg-ok-soft text-ok",
      )}
      role={tone === "error" ? "alert" : "status"}
    >
      {children}
    </div>
  );
}
