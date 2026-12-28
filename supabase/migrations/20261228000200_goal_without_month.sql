-- The race date follows the Monday the athlete picks, so the template cannot
-- name a month. A plan whose race is in June keeps its text. Idempotent.

update programs
set goal = replace(goal, ' a principios de junio', '')
where goal like '% a principios de junio%'
  and (is_template or extract(month from race_on) is distinct from 6);
