-- Le classement régional se cumule tournoi après tournoi : on garde le détail nécessaire au départage
-- (points, différence d'essais, essais marqués, nombre de participations) et la dernière date open prise en compte.
alter table public.regional_rankings
  add column if not exists tries_diff int not null default 0,
  add column if not exists tries int not null default 0,
  add column if not exists participations int not null default 0,
  add column if not exists through_round int not null default 0;
