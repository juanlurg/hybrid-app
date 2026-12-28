"use server";

import { revalidatePath } from "next/cache";

import {
  clearWatch,
  syncWatch,
  watchAccount,
  WatchError,
} from "@/lib/data/watch-sync";
import { createClient, getUser } from "@/lib/supabase/server";

type Result = { ok: boolean; error?: string };

const failure = (cause: unknown): Result => {
  if (cause instanceof WatchError) return { ok: false, error: cause.message };
  throw cause;
};

/** Save the athlete's intervals.icu key, once it proves to work, and send the week. */
export async function linkWatch(apiKey: string): Promise<Result> {
  const user = await getUser();
  if (!user) return { ok: false, error: "Sin sesión iniciada." };
  const key = apiKey.trim();
  if (!key) return { ok: false, error: "Pega tu clave de intervals.icu." };

  try {
    await watchAccount(key);
  } catch (cause) {
    return failure(cause);
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("watch_links")
    .upsert({ user_id: user.id, api_key: key });
  if (error) return { ok: false, error: error.message };

  await syncWatch(user.id);
  revalidatePath("/tu", "layout");
  return { ok: true };
}

/** Forget the key and take the runs still to come off the calendar. */
export async function unlinkWatch(): Promise<Result> {
  const user = await getUser();
  if (!user) return { ok: false, error: "Sin sesión iniciada." };
  const supabase = await createClient();
  const { data: link } = await supabase
    .from("watch_links")
    .select("api_key")
    .eq("user_id", user.id)
    .maybeSingle();

  // A key revoked over there must still be removable here.
  if (link) await clearWatch(link.api_key).catch(() => {});

  const { error } = await supabase
    .from("watch_links")
    .delete()
    .eq("user_id", user.id);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/tu", "layout");
  return { ok: true };
}
