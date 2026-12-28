import type { ReactNode } from "react";

import { Screen, Section, TopBar } from "@/components/ui/kit";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    // Its own height, not a share of the body's: a taller page keeps its ground.
    <Screen className="min-h-dvh flex-none">
      <TopBar title="Bloques" />
      <Section>{children}</Section>
    </Screen>
  );
}
