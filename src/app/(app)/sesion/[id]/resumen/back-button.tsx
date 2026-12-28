"use client";

import { useRouter } from "next/navigation";

import { Cta } from "@/components/ui/kit";

/** Back to wherever an old session was opened from: the log, the week, a day. */
export function BackButton() {
  const router = useRouter();
  return (
    <Cta
      onClick={() =>
        window.history.length > 1
          ? router.back()
          : router.push("/temporada/sesiones")
      }
    >
      Volver
    </Cta>
  );
}
