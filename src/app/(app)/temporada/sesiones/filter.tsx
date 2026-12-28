"use client";

import { useRouter } from "next/navigation";

import { Segmented } from "@/components/ui/kit";

/** Everything, or only what was left halfway or skipped. */
export function LogFilter({ value }: { value: "todas" | "incompletas" }) {
  const router = useRouter();
  return (
    <Segmented
      value={value}
      options={[
        { value: "todas", label: "Todas" },
        { value: "incompletas", label: "Incompletas" },
      ]}
      onChange={(ver) =>
        router.replace(
          `/temporada/sesiones${ver === "todas" ? "" : `?ver=${ver}`}`,
        )
      }
    />
  );
}
