import { redirect } from "next/navigation";

import { loadAthlete } from "@/lib/data/athlete";
import { createClient, getUser } from "@/lib/supabase/server";
import { startOfWeek, todayIso } from "@/lib/domain/calendar";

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
    .select("slug, name, goal")
    .eq("is_template", true)
    .order("name");

  return (
    <OnboardingForm
      templates={(templates ?? []).map((t) => ({
        slug: t.slug ?? "",
        name: t.name,
        goal: t.goal,
      }))}
      defaultStart={startOfWeek(todayIso())}
    />
  );
}
