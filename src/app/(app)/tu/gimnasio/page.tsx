import { Screen, TopBar } from "@/components/ui/kit";
import { requireAthlete } from "@/lib/data/athlete";

import { GymForm } from "./gym-form";

export default async function GimnasioPage() {
  const { ctx } = await requireAthlete();
  const p = ctx.profile;

  return (
    <Screen>
      <TopBar title="Mi gimnasio" href="/tu" />
      <GymForm
        initial={{
          available_equipment: p.available_equipment,
          bar_kg: Number(p.bar_kg),
          plates_kg: p.plates_kg.map(Number),
          dumbbell_step_kg: Number(p.dumbbell_step_kg),
          pulley_step_kg: Number(p.pulley_step_kg),
          kettlebells_kg: p.kettlebells_kg.map(Number),
          rounding_kg: Number(p.rounding_kg),
        }}
      />
    </Screen>
  );
}
