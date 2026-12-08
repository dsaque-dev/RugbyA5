-- Classement régional automatique : résultats de chaque open et totaux de départ.
--  * regional_base : totaux officiels de la ligue à une date donnée (après D3), qui ne changent plus ;
--  * open_results  : place, différence d'essais et essais de chaque équipe à chaque open joué avec l'application.
-- Le classement (regional_rankings) se recalcule à partir de ces deux tables : renvoyer un open remplace ses résultats.
create table if not exists public.regional_base (
  season_id uuid not null references public.seasons (id) on delete cascade,
  category text not null check (category in ('OPEN_M', 'P35', 'MIXTE', 'M35', 'M50', 'OPEN_F')),
  team_id uuid not null references public.teams (id) on delete cascade,
  points numeric not null default 0,
  tries_diff int not null default 0,
  tries int not null default 0,
  participations int not null default 0,
  /** Dernière date open comprise dans ces totaux. */
  through_round int not null,
  primary key (season_id, category, team_id)
);

create table if not exists public.open_results (
  season_id uuid not null references public.seasons (id) on delete cascade,
  category text not null check (category in ('OPEN_M', 'P35', 'MIXTE', 'M35', 'M50', 'OPEN_F')),
  round_number int not null check (round_number > 0),
  team_id uuid not null references public.teams (id) on delete cascade,
  place int not null check (place > 0),
  tries_diff int not null default 0,
  tries int not null default 0,
  created_at timestamptz not null default now(),
  primary key (season_id, category, round_number, team_id)
);

alter table public.regional_base enable row level security;
alter table public.open_results enable row level security;

drop policy if exists base_select on public.regional_base;
create policy base_select on public.regional_base for select to anon, authenticated using (true);
drop policy if exists base_admin on public.regional_base;
create policy base_admin on public.regional_base for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
drop policy if exists results_select on public.open_results;
create policy results_select on public.open_results for select to anon, authenticated using (true);
drop policy if exists results_admin on public.open_results;
create policy results_admin on public.open_results for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

grant select on public.regional_base, public.open_results to anon;
grant select, insert, update, delete on public.regional_base, public.open_results to authenticated;

-- Les totaux déjà chargés dans le classement (après D3) deviennent les totaux de départ.
insert into public.regional_base (season_id, category, team_id, points, tries_diff, tries, participations, through_round)
select season_id, category, team_id, points, tries_diff, tries, participations, through_round
from public.regional_rankings
where through_round > 0
on conflict (season_id, category, team_id) do nothing;
