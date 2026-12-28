import "server-only";

import { after } from "next/server";
import { z } from "zod";

import { loadAthleteFor, type LoadedAthlete } from "@/lib/data/athlete";
import { addDays, startOfWeek, todayIso } from "@/lib/domain/calendar";
import {
  pairRuns,
  plannedRuns,
  recordedRuns,
  type RunWatch,
  WATCH_DAYS,
  WATCH_PREFIX,
} from "@/lib/domain/watch";
import { driftFromSamples } from "@/lib/engine/run";
import type { QueueOp } from "@/lib/offline/queue";
import { createAdminClient } from "@/lib/supabase/server";

/**
 * Mirrors the next week of runs into the athlete's intervals.icu
 * calendar, which forwards them to the watch, and reads back the ones it
 * recorded. Only events marked `WATCH_PREFIX` are touched.
 */

const API = "https://intervals.icu/api/v1";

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
    id: z.string(),
    type: z.string().nullish(),
    start_date_local: z.string(),
    moving_time: z.number().nullish(),
    distance: z.number().nullish(),
    average_heartrate: z.number().nullish(),
    icu_rpe: z.number().int().min(1).max(10).nullish().catch(null),
  }),
);

const activityDetail = z.object({
  max_heartrate: z.number().nullish(),
  icu_hr_zones: z.array(z.number()).nullish(),
  icu_hr_zone_times: z.array(z.number()).nullish(),
  icu_intervals: z
    .array(
      z.object({
        type: z.string().nullish(),
        moving_time: z.number().nullish(),
        distance: z.number().nullish(),
        average_heartrate: z.number().nullish(),
        max_heartrate: z.number().nullish(),
      }),
    )
    .nullish(),
});

const streams = z.array(
  z.object({ type: z.string(), data: z.array(z.number().nullable()) }),
);

const kmOf = (metres: number | null | undefined) =>
  metres ? Math.round(metres / 10) / 100 : null;
const bpmOf = (bpm: number | null | undefined) =>
  bpm ? Math.round(bpm) : null;

/**
 * What the workouts depend on over there: the running LTHR intervals.icu
 * turns our percentages back into bpm with, and whether they go to a Huawei.
 */
export async function watchAccount(
  key: string,
): Promise<{ watchLthr: number; everyStep: boolean }> {
  const [settings, { huawei_upload_workouts }] = await Promise.all([
    call(key, "/athlete/0/sport-settings").then((r) => sportSettings.parse(r)),
    call(key, "/athlete/0").then((r) => account.parse(r)),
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
      `/athlete/0/events?oldest=${today}&newest=${addDays(today, WATCH_DAYS - 1)}`,
    ),
  );
  return events.filter((e) => e.external_id?.startsWith(WATCH_PREFIX));
}

async function deleteEvents(key: string, ids: number[]) {
  if (ids.length === 0) return;
  await call(key, "/athlete/0/events/bulk-delete", {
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
      .select("scheduled_on, slot_id, session_type, status")
      .eq("user_id", userId)
      .not("slot_id", "is", null)
      .in("status", ["in_progress", "done", "partial", "skipped"])
      .gte("scheduled_on", startOfWeek(today))
      .lte("scheduled_on", addDays(today, WATCH_DAYS - 1)),
  ]);
  if (error) throw new Error(error.message);

  const settled = (sessions ?? []).filter(
    (s) =>
      s.scheduled_on >= today &&
      s.session_type.startsWith("run") &&
      s.status !== "in_progress",
  );
  const runs = athlete
    ? plannedRuns({
        ctx: athlete.ctx,
        config: athlete.config,
        sessions: sessions ?? [],
        today,
        skip: new Set(settled.map((s) => s.scheduled_on)),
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
  const doneToday = settled.some(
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
      "/athlete/0/events/bulk?upsert=true&upsertOnUid=false&updatePlanApplied=false",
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

/** How far back a logged run still gets its detail, and how many per read. */
const DETAIL_DAYS = 35;
const DETAILS_PER_READ = 10;

/**
 * Pa:HR drift off the samples: intervals.icu's own `decoupling` needs a
 * power meter, so a run comes without it. Losing it does not lose the laps:
 * a long run without drift is read again the next time.
 */
async function readDrift(key: string, activityId: string) {
  try {
    const all = streams.parse(
      await call(
        key,
        `/activity/${encodeURIComponent(activityId)}/streams.json?types=time&types=distance&types=heartrate`,
      ),
    );
    const of = (type: string) => all.find((s) => s.type === type)?.data ?? [];
    const drift = driftFromSamples(of("time"), of("distance"), of("heartrate"));
    return drift != null && Math.abs(drift) <= 50 ? drift : null;
  } catch (cause) {
    console.error("[watch] reading a run's drift failed", {
      message: cause instanceof Error ? cause.message : String(cause),
    });
    return null;
  }
}

/** One activity's zones and laps, for the session it was. */
async function readDetail(
  key: string,
  run: { sessionId: string; activityId: string; long: boolean },
): Promise<QueueOp> {
  const a = activityDetail.parse(
    await call(
      key,
      `/activity/${encodeURIComponent(run.activityId)}?intervals=true`,
    ),
  );
  const times = a.icu_hr_zone_times ?? [];
  return {
    kind: "run_detail",
    sessionId: run.sessionId,
    maxHr: bpmOf(a.max_heartrate),
    // Drift only means something at a steady effort.
    decouplingPct: run.long ? await readDrift(key, run.activityId) : null,
    watch: {
      activityId: run.activityId,
      zones: (a.icu_hr_zones ?? []).map((upToBpm, i) => ({
        upToBpm,
        seconds: times[i] ?? 0,
      })),
      laps: (a.icu_intervals ?? []).slice(0, 100).map((l) => ({
        work: l.type !== "RECOVERY",
        seconds: l.moving_time ?? 0,
        km: kmOf(l.distance),
        avgHr: bpmOf(l.average_heartrate),
        maxHr: bpmOf(l.max_heartrate),
      })),
    },
    loggedAt: new Date().toISOString(),
  };
}

/**
 * What the watch recorded and the app lacks: the runs of the last week
 * without figures and, where `run_detail` is on, the zones and laps of the
 * ones already logged. It goes back to the client, which queues it like any
 * other run: `/api/sync` stays the only writer.
 */
export async function runsFromWatch(athlete: LoadedAthlete): Promise<QueueOp[]> {
  const db = createAdminClient();
  const today = todayIso();
  const from = addDays(today, 1 - WATCH_DAYS);
  const { data: link, error: linkError } = await db
    .from("watch_links")
    .select("api_key, run_detail")
    .eq("user_id", athlete.userId)
    .maybeSingle();
  if (linkError) throw new Error(linkError.message);
  if (!link) return [];

  const oldest = link.run_detail ? addDays(today, 1 - DETAIL_DAYS) : from;
  const [{ data, error }, recorded] = await Promise.all([
    db
      .from("sessions")
      .select(
        "id, slot_id, scheduled_on, session_type, status, run_logs(duration_seconds, distance_km, avg_hr, perceived_effort, notes, decoupling_pct, watch)",
      )
      .eq("user_id", athlete.userId)
      .neq("status", "planned")
      .gte("scheduled_on", startOfWeek(oldest))
      // A run done early is filed under a day still to come.
      .lte("scheduled_on", addDays(today, WATCH_DAYS - 1)),
    call(
      link.api_key,
      `/athlete/0/activities?oldest=${oldest}&newest=${today}`,
    ).then((r) => activities.parse(r)),
  ]);
  if (error) throw new Error(error.message);
  const filed = data ?? [];
  const sessions = filed.filter(
    (s) => s.scheduled_on >= oldest && s.session_type.startsWith("run"),
  );

  const runs = recorded
    .filter((a) => ["Run", "TrailRun", "VirtualRun"].includes(a.type ?? ""))
    .map((a) => ({
      id: a.id,
      date: a.start_date_local.slice(0, 10),
      seconds: a.moving_time ?? 0,
      km: kmOf(a.distance),
      avgHr: bpmOf(a.average_heartrate),
      rpe: a.icu_rpe ?? null,
    }));

  const ops = recordedRuns({
    ctx: athlete.ctx,
    config: athlete.config,
    sessions: filed,
    activities: runs.filter((a) => a.date >= from),
    logged: new Map(
      sessions
        .filter((s) => s.slot_id != null)
        .map((s) => [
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
  if (!link.run_detail) return ops;

  const taken = new Set(
    sessions.map((s) => (s.run_logs?.watch as RunWatch | null)?.activityId),
  );
  const paired = pairRuns(
    sessions
      .filter((s) => s.run_logs && !s.run_logs.watch)
      .map((s) => ({
        sessionId: s.id,
        scheduledOn: s.scheduled_on,
        seconds: s.run_logs!.duration_seconds,
        km: s.run_logs!.distance_km,
      })),
    runs.filter((a) => !taken.has(a.id)),
  );
  // Read already, but a long run whose drift did not come.
  const driftless = sessions.flatMap((s) => {
    const watch = s.run_logs?.watch as RunWatch | null | undefined;
    return watch &&
      s.session_type === "run_long" &&
      s.run_logs!.decoupling_pct == null
      ? [{ sessionId: s.id, activityId: watch.activityId }]
      : [];
  });
  const long = new Set(
    sessions.filter((s) => s.session_type === "run_long").map((s) => s.id),
  );
  // One that fails is asked for again the next time the app opens.
  const details = await Promise.allSettled(
    [...paired, ...driftless]
      .slice(0, DETAILS_PER_READ)
      .map((p) =>
        readDetail(link.api_key, { ...p, long: long.has(p.sessionId) }),
      ),
  );
  for (const d of details) {
    if (d.status === "fulfilled") ops.push(d.value);
    else {
      console.error("[watch] reading a run's detail failed", {
        message: d.reason instanceof Error ? d.reason.message : String(d.reason),
      });
    }
  }
  return ops;
}
