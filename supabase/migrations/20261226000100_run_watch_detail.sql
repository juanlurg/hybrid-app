-- What the watch knows about a run beyond its totals: time in each pulse
-- zone and the figures of every lap. Written by /api/sync, read by the coach.
alter table public.run_logs add column watch jsonb;

-- Who gets it. One athlete first: intervals.icu asks apps with several
-- users for OAuth, not a personal key each.
alter table public.watch_links add column run_detail boolean not null default false;

update public.watch_links set run_detail = true
where user_id = '6836ba0a-eac8-41f1-beae-38ce69d6dcd8';
