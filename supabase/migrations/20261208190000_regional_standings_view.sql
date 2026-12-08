-- Classement du championnat lisible par tous (y compris sans compte) : noms d'équipes et de clubs inclus,
-- sans exposer le responsable de l'équipe ni ouvrir la table des équipes.
create or replace view public.regional_standings as
select
  r.season_id,
  s.label as season_label,
  s.starts_on as season_starts_on,
  r.category,
  r.team_id,
  t.name as team_name,
  c.name as club_name,
  c.code as club_code,
  r.rank,
  r.points,
  r.tries_diff,
  r.tries,
  r.participations,
  r.through_round
from public.regional_rankings r
join public.seasons s on s.id = r.season_id
join public.teams t on t.id = r.team_id
join public.clubs c on c.id = t.club_id;

grant select on public.regional_standings to anon, authenticated;
