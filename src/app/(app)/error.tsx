"use client";

import { useEffect } from "react";

import { ActionBar, Cta, Screen, TopBar } from "@/components/ui/kit";

export default function AppError({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <Screen>
      <TopBar title="Bloques" />
      <div className="column flex-1 pt-6">
        <h2 className="text-head">No se ha podido abrir</h2>
        <p className="mt-3 text-note text-mut">
          Lo que hayas apuntado sigue guardado en el teléfono.
        </p>
      </div>
      <ActionBar>
        <Cta onClick={() => unstable_retry()}>Probar otra vez</Cta>
      </ActionBar>
    </Screen>
  );
}
