-- ═══════════════════════════════════════════════════════════════
-- Torso progresses like the legs: a strength day can carry two basics.
--
-- Press banca and press militar already took their weight from the RM
-- (load_mode 'engine') but were not basics, so they sat between the two
-- progressions: the wave's kilos without its rep range (4×6-8 at 85 %),
-- no regression, no double progression, no re-test. They become the
-- second basic of their day — own lift, own regression.
-- ═══════════════════════════════════════════════════════════════

-- One basic per LIFT in a slot, not one per slot: each regression still
-- has a single owner. Two untracked basics stay impossible.
drop index public.program_exercises_one_primary_per_slot;

create unique index program_exercises_one_primary_per_lift
  on public.program_exercises (slot_id, coalesce(lift_key, ''))
  where is_primary;

-- The Plan Maestro and its clones, in the phases that progress. The
-- readaptation (F0-bis) keeps its single basic: nothing progresses there.
update public.program_exercises e
set is_primary = true,
    tag = 'BÁSICO',
    notes = case
      when e.notes = 'De pie · doble progresión' then 'De pie.'
      else e.notes
    end
from public.program_slots sl, public.program_phases ph
where e.slot_id = sl.id
  and sl.phase_id = ph.id
  and ph.key in ('F2', 'F3', 'F4')
  and exists (
    select 1 from public.program_phases fb
    where fb.program_id = ph.program_id and fb.key = 'F0-bis'
  )
  and not e.is_primary
  and e.load_mode = 'engine'
  and e.lift_key in ('banca', 'militar')
  and not exists (
    select 1 from public.program_exercises o
    where o.slot_id = e.slot_id
      and o.lift_key = e.lift_key
      and o.id <> e.id
      and (o.is_primary or o.position < e.position)
  );

-- The day's subtitle names its basics.
update public.program_slots sl
set subtitle = v.next
from (values
  ('F2', 'A', 'Pierna bilateral + empuje · sentadilla', 'Pierna bilateral + empuje · sentadilla y banca'),
  ('F2', 'B', 'Torso + glúteo pesado · hip thrust',     'Torso + glúteo pesado · hip thrust y militar'),
  ('F4', 'A', 'Mantenimiento 40-45′ · sentadilla',      'Mantenimiento 40-45′ · sentadilla y banca'),
  ('F4', 'B', 'Mantenimiento 40-45′ · RDL',             'Mantenimiento 40-45′ · RDL y militar')
) as v(phase_key, slot_key, prev, next),
  public.program_phases ph
where sl.phase_id = ph.id
  and ph.key = v.phase_key
  and sl.key = v.slot_key
  and sl.subtitle = v.prev;

-- A session can now release two lifts, so the clean event's key names
-- its lift. Rewritten in place: a corrected old session lands on its row.
update public.engine_events ev
set dedup_key = ev.dedup_key || ':' || l.key
from public.lifts l
where ev.lift_id = l.id
  and ev.kind = 'clean_reset'
  and ev.dedup_key like '%:clean';
