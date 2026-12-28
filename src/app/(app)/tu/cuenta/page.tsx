import { Cta, Screen, TopBar } from "@/components/ui/kit";
import { signOut } from "@/lib/actions/auth";
import { requireAthlete } from "@/lib/data/athlete";

import { AccountForm } from "./account-form";

export default async function CuentaPage() {
  const { ctx, email } = await requireAthlete();
  const p = ctx.profile;

  return (
    <Screen>
      <TopBar title="Cuenta" href="/tu" />
      <div className="column above-nav pt-3">
        <AccountForm
          initial={{
            display_name: p.display_name,
            body_weight_kg: p.body_weight_kg == null ? null : Number(p.body_weight_kg),
          }}
          email={email}
        />
        <form action={signOut} className="mt-6 flex">
          <Cta tone="quiet" type="submit" className="flex-1">
            Cerrar sesión
          </Cta>
        </form>
      </div>
    </Screen>
  );
}
