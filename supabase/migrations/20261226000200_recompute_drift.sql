-- The drift of these long runs was computed with the warm-up in. Cleared, the
-- app works it out again the next time it opens. Matched on the value too, so
-- one typed since stays. Apply after the code that skips the warm-up is live.
update public.run_logs r set decoupling_pct = null
from public.sessions s
where s.id = r.session_id
  and s.user_id = '6836ba0a-eac8-41f1-beae-38ce69d6dcd8'
  and s.session_type = 'run_long'
  and r.watch is not null
  and (s.scheduled_on, r.decoupling_pct) in (
    ('2026-11-28', 10.1),
    ('2026-12-12', 8.2),
    ('2026-12-19', 7.0),
    ('2026-12-26', 6.4)
  );
