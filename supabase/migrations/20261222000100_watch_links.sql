-- One row per athlete who sends their runs to a watch through
-- intervals.icu. Its own table, not a profiles column: the profile is
-- read with `select *` and dumped whole into the export, and an API key
-- belongs in neither.
create table public.watch_links (
  user_id uuid primary key references auth.users (id) on delete cascade,
  api_key text not null,
  synced_at timestamptz,
  /* Why the last sync did not go through; null once one does. */
  last_error text
);

alter table public.watch_links enable row level security;

create policy "watch_links: owner only"
  on public.watch_links for all
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
