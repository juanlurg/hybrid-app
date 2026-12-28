"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

import { Chip } from "@/components/ui/kit";

/**
 * Which lift the page is about. A real URL change, so the server works the
 * whole sum out again; it replaces, so back still leaves the page.
 */
export function LiftPicker({
  lifts,
  active,
}: {
  lifts: Array<{ key: string; name: string }>;
  active: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <div className="flex flex-wrap gap-2">
      {lifts.map((lift) => (
        <Chip
          key={lift.key}
          active={lift.key === active}
          disabled={pending}
          onClick={() =>
            startTransition(() =>
              router.replace(`/tu/pesos?lift=${encodeURIComponent(lift.key)}`, {
                scroll: false,
              }),
            )
          }
        >
          {lift.name}
        </Chip>
      ))}
    </div>
  );
}
