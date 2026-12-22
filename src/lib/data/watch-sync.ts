import "server-only";

import { after } from "next/server";
import { z } from "zod";

import { loadAthleteFor, type LoadedAthlete } from "@/lib/data/athlete";
import { addDays, todayIso } from "@/lib/domain/calendar";
import {
  plannedRuns,
  recordedRuns,
  WATCH_DAYS,
  WATCH_PREFIX,
} from "@/lib/domain/watch";
import type { QueueOp } from "@/lib/offline/queue";
import { createAdminClient } from "@/lib/supabase/server";

/**
 * Mirrors the next week of runs into the athlete's intervals.icu
 * calendar, which forwards them to the watch, and reads back the ones it
 * recorded. Only events marked `WATCH_PREFIX` are touched.
 */

const API = "https://intervals.icu/api/v1/athlete/0";

/** A failure the athlete can read and act on. */
export class WatchError extends Error {}

async function call(
  key: string,
  path: string,
  init?: { method: "POST" | "PUT"; body: unknown },
): Promise<unknown> {
  const res = await fetch(`${API}${path}`, {
    method: init?.method ?? "GET",
    headers: {
      Authorization: `Basic ${Buffer.from(`API_KEY:${key}`).toString("base64")}`,
      "Content-Type": "application/json",
    },
    body: init ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  }).catch(() => {
    throw new WatchError("intervals.icu no responde.");
  });
  if (res.status === 401 || res.status === 403) {
    throw new WatchError("intervals.icu no acepta la clave.");
  }
  if (!res.ok) throw new WatchError(`intervals.icu ha fallado (${res.status}).`);
  return res.json();
}

const sportSettings = z.array(
  z.object({ types: z.array(z.string()), lthr: z.number().nullish() }),
);

const account = z.object({ huawei_upload_workouts: z.boolean().nullish() });

const calendarEvents = z.array(
  z.object({
    id: z.number(),
    external_id: z.string().nullish(),
    start_date_local: z.string(),
    name: z.string().nullish(),
    description: z.string().nullish(),
  }),
);

const activities = z.array(
  z.object({
    type: z.string().nullish(),
    start_date_local: z.string(),
    moving_time: z.number().nullish(),
    distance: z.number().nullish(),
    average_heartrate: z.number().nullish(),
    icu_rpe: z.number().int().min(1).max(10).nullish().catch(null),
  }),
);

/**
 * What the workouts depend on over there: the running LTHR intervals.icu
 * turns our percentages back into bpm with, and whether they go to a Huawei.
 */
export async function watchAccount(
  key: string,
): Promise<{ watchLthr: number; everyStep: boolean }> {
  const [settings, { huawei_upload_workouts }] = await Promise.all([
    call(key, "/sport-settings").then((r) => sportSettings.parse(r)),
    call(key, "").then((r) => account.parse(r)),
  ]);
  const lthr = settings.find((s) => s.types.includes("Run"))?.lthr;
  if (!lthr) {
    throw new WatchError("Falta tu pulso umbral de carrera en intervals.icu.");
  }
  return { watchLthr: lthr, everyStep: huawei_upload_workouts ?? false };
}

async function ownEvents(key: string) {
  const today = todayIso();
  const events = calendarEvents.parse(
    await call(
      key,
      `/events?oldest=${today}&newest=${addDays(today, WATCH_DAYS - 1)}`,
    ),
  );
  return events.filter((e) => e.external_id?.startsWith(WATCH_PREFIX));
}

async function deleteEvents(key: string, ids: number[]) {
  if (ids.length === 0) return;
  await call(key, "/events/bulk-delete", {
    method: "PUT",
    body: ids.map((id) => ({ id })),
  });
}

/** Take back every run still to come — for when the athlete disconnects. */
export async function clearWatch(key: string) {
  await deleteEvents(key, (await ownEvents(key)).map((e) => e.id));
}

async function push(
  db: ReturnType<typeof createAdminClient>,
  userId: string,
  key: string,
) {
  const today = todayIso();
  const [athlete, target, current, { data: sessions, error }] = await Promise.all([
    loadAthleteFor(db, { id: userId, email: null }),
    watchAccount(key),
    ownEvents(key),
    db
      .from("sessions")
      .select("scheduled_on, status")
      .eq("user_id", userId)
      .in("session_type", ["run_quality", "run_long", "run_easy", "run_test"])
      .not("slot_id", "is", null)
      .in("status", ["done", "partial", "skipped"])
      .gte("scheduled_on", today)
      .lte("scheduled_on", addDays(today, WATCH_DAYS - 1)),
  ]);
  if (error) throw new Error(error.message);

  const settled = new Set((sessions ?? []).map((s) => s.scheduled_on));
  const runs = athlete
    ? plannedRuns({
        ctx: athlete.ctx,
        config: athlete.config,
        today,
        skip: settled,
        ...target,
      })
    : [];

  // Only what changed goes out: every write makes the watch reload.
  const byId = new Map(current.map((e) => [e.external_id, e]));
  const changed = runs.filter((r) => {
    const e = byId.get(r.external_id);
    return (
      !e ||
      e.name !== r.name ||
      e.description !== r.description ||
      e.start_date_local !== r.start_date_local
    );
  });
  // Today's run once done stays: intervals.icu pairs the activity with it.
  const doneToday = sessions?.some(
    (s) => s.scheduled_on === today && s.status !== "skipped",
  );
  const wanted = new Set(runs.map((r) => r.external_id));
  if (doneToday) wanted.add(`${WATCH_PREFIX}${today}`);

  await deleteEvents(
    key,
    current.filter((e) => !wanted.has(e.external_id!)).map((e) => e.id),
  );
  if (changed.length > 0) {
    await call(
      key,
      "/events/bulk?upsert=true&upsertOnUid=false&updatePlanApplied=false",
      { method: "POST", body: changed },
    );
  }
}

/** Send this athlete's week, if they linked a watch. Never throws. */
export async function syncWatch(userId: string): Promise<void> {
  const db = createAdminClient();
  const { data: link } = await db
    .from("watch_links")
    .select("api_key")
    .eq("user_id", userId)
    .maybeSingle();
  if (!link) return;

  let lastError: string | null = null;
  try {
    await push(db, userId, link.api_key);
  } catch (cause) {
    console.error("[watch] sync failed", {
      message: cause instanceof Error ? cause.message : String(cause),
    });
    lastError =
      cause instanceof WatchError
        ? cause.message
        : "No se han podido enviar las carreras.";
  }
  await db
    .from("watch_links")
    .update(
      lastError
        ? { last_error: lastError }
        : { last_error: null, synced_at: new Date().toISOString() },
    )
    .eq("user_id", userId);
}

/** After the response: a plan edit never waits on intervals.icu. */
export function queueWatchSync(userId: string) {
  after(() => syncWatch(userId));
}

/**
 * The runs of the last week the watch recorded and the app has no figures
 * for. They go back to the client, which queues them like any other run:
 * `/api/sync` stays the only writer.
 */
export async function runsFromWatch(athlete: LoadedAthlete): Promise<QueueOp[]> {
  const db = createAdminClient();
  const today = todayIso();
  const from = addDays(today, 1 - WATCH_DAYS);
  const [{ data: link }, { data: sessions, error }] = await Promise.all([
    db
      .from("watch_links")
      .select("api_key")
      .eq("user_id", athlete.userId)
      .maybeSingle(),
    db
      .from("sessions")
      .select(
        "scheduled_on, status, run_logs(duration_seconds, distance_km, avg_hr, perceived_effort, notes)",
      )
      .eq("user_id", athlete.userId)
      .in("session_type", ["run_quality", "run_long", "run_easy", "run_test"])
      .not("slot_id", "is", null)
      .neq("status", "planned")
      .gte("scheduled_on", from)
      .lte("scheduled_on", today),
  ]);
  if (error) throw new Error(error.message);
  if (!link) return [];

  const recorded = activities.parse(
    await call(link.api_key, `/activities?oldest=${from}&newest=${today}`),
  );
  return recordedRuns({
    ctx: athlete.ctx,
    config: athlete.config,
    activities: recorded
      .filter((a) => ["Run", "TrailRun", "VirtualRun"].includes(a.type ?? ""))
      .map((a) => ({
        date: a.start_date_local.slice(0, 10),
        seconds: a.moving_time ?? 0,
        km: a.distance ? Math.round(a.distance / 10) / 100 : null,
        avgHr: a.average_heartrate ? Math.round(a.average_heartrate) : null,
        rpe: a.icu_rpe ?? null,
      })),
    logged: new Map(
      (sessions ?? []).map((s) => [
        s.scheduled_on,
        {
          closed:
            s.status !== "done" ||
            (s.run_logs?.duration_seconds ??
              s.run_logs?.distance_km ??
              s.run_logs?.avg_hr) != null,
          rpe: s.run_logs?.perceived_effort ?? null,
          notes: s.run_logs?.notes ?? "",
        },
      ]),
    ),
  });
}
