-- Le classement régional se cumule tournoi après tournoi : on garde le détail nécessaire au départage
-- (points, différence d'essais, essais marqués, nombre de participations) et la dernière date open prise en compte.
alter table public.regional_rankings
  add column tries_diff int not null default 0,
  add column tries int not null default 0,
  add column participations int not null default 0,
  add column through_round int not null default 0;
