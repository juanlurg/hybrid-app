import { StrengthColorToggle, ThemeToggle } from "@/components/theme-toggle";
import { Screen, TopBar } from "@/components/ui/kit";
import { requireAthlete } from "@/lib/data/athlete";

import { SessionForm } from "./session-form";

export default async function PantallaPage() {
  const p = (await requireAthlete()).ctx.profile;

  return (
    <Screen>
      <TopBar title="Sesión y pantalla" href="/tu" />
      <div className="column above-nav pt-6">
        <h2 className="text-lead">Tema</h2>
        <div className="mt-3">
          <ThemeToggle />
        </div>
        <h2 className="mt-8 flex items-center gap-3 text-lead">
          Color de fuerza
          {/* This screen is paper: the mark is where the choice shows. */}
          <span aria-hidden className="k-strength size-6 rounded-sm bg-tab-on" />
        </h2>
        <div className="mt-3">
          <StrengthColorToggle />
        </div>
        <h2 className="mt-8 text-lead">Mientras entrenas</h2>
        <SessionForm
          initial={{
            auto_rest_timer: p.auto_rest_timer,
            rest_sound: p.rest_sound,
            rest_vibration: p.rest_vibration,
            keep_screen_awake: p.keep_screen_awake,
            show_plate_breakdown: p.show_plate_breakdown,
          }}
        />
      </div>
    </Screen>
  );
}
