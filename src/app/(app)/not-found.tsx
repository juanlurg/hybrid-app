import { ActionBar, CtaLink, Screen, TopBar } from "@/components/ui/kit";

export default function NotFound() {
  return (
    <Screen>
      <TopBar title="Bloques" />
      <div className="column flex-1 pt-6">
        <h2 className="text-head">Esto ya no existe</h2>
        <p className="mt-3 text-note text-mut">Puede ser de un plan anterior.</p>
      </div>
      <ActionBar>
        <CtaLink href="/">Ir a Hoy</CtaLink>
      </ActionBar>
    </Screen>
  );
}
