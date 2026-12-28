import { redirect } from "next/navigation";

import { loadAthlete } from "@/lib/data/athlete";
import { createClient, getUser } from "@/lib/supabase/server";
import { daysBetween, startOfWeek, todayIso } from "@/lib/domain/calendar";

import { OnboardingForm } from "./onboarding-form";

export const dynamic = "force-dynamic";

export default async function OnboardingPage() {
  const user = await getUser();
  if (!user) redirect("/entrar");

  const athlete = await loadAthlete();
  if (athlete) redirect("/");

  const supabase = await createClient();
  const { data: templates } = await supabase
    .from("programs")
    .select("slug, name, goal, starts_on, race_on")
    .eq("is_template", true)
    .order("name");

  return (
    <OnboardingForm
      templates={(templates ?? []).map((t) => ({
        slug: t.slug ?? "",
        name: t.name,
        goal: t.goal,
        raceInDays:
          t.starts_on && t.race_on ? daysBetween(t.starts_on, t.race_on) : null,
      }))}
      defaultStart={startOfWeek(todayIso())}
    />
  );
}
