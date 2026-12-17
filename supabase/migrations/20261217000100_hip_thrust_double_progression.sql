-- ═══════════════════════════════════════════════════════════════
-- The day-A hip thrust is an accessory: double progression.
--
-- The heavy hip thrust is the basic of day B. The one on day A (3×8-10
-- in F2, 8s in F3/F4) still took the wave's kilos, so on the 85 % week
-- it asked for 8-10 reps at a 5-rep load — and, not being a basic, it
-- never reacted to a miss nor climbed on a clean day.
--
-- It becomes a fixed-load row like every other accessory. It starts at
-- 70 % of the athlete's hip thrust RM (8 reps with room to spare); from
-- there the prescription follows the bar. The Plan Maestro and its
-- clones, in the phases that progress.
-- ═══════════════════════════════════════════════════════════════

update public.program_exercises e
set load_mode = 'fixed',
    lift_key = null,
    fixed_weight_kg =
      round(0.70 * coalesce(l.e1rm_kg, d.default_e1rm_kg) / 2.5) * 2.5
from public.program_slots sl
join public.program_phases ph on ph.id = sl.phase_id
join public.programs p on p.id = ph.program_id
left join public.lifts l on l.user_id = p.user_id and l.key = 'hipthrust'
left join public.program_lift_defaults d
  on d.program_id = p.id and d.lift_key = 'hipthrust'
where e.slot_id = sl.id
  and ph.key in ('F2', 'F3', 'F4')
  and exists (
    select 1 from public.program_phases fb
    where fb.program_id = ph.program_id and fb.key = 'F0-bis'
  )
  and not e.is_primary
  and e.load_mode = 'engine'
  and e.lift_key = 'hipthrust';
