-- The screens tie a superset with a bar, from `superset_group`. The notes
-- said it again in prose on every row. Strip that sentence, templates and
-- clones alike, and keep the cue beside it ("Rodilla estirada."). Idempotent.

update program_exercises
set notes = btrim(
  regexp_replace(notes, '\s*(Superserie|Triserie) con [^.]*\.', '', 'g')
)
where superset_group is not null
  and notes ~ '(Superserie|Triserie) con ';
