-- Effectif d'une équipe : joueurs, arbitres et entraîneurs connus, saisis une fois
-- et cochés ensuite sur chaque feuille de match. Données personnelles : jamais publiques.
create table if not exists public.team_roster (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  kind text not null check (kind in ('player', 'referee', 'coach')),
  last_name text not null default '',
  first_name text not null default '',
  licence text not null default '',
  minor boolean not null default false,
  trained boolean not null default false,
  qualification text not null default '' check (qualification in ('', 'D', 'ECF')),
  created_at timestamptz not null default now(),
  check (length(trim(last_name)) > 0 or length(trim(first_name)) > 0 or length(trim(licence)) > 0)
);

-- Une personne n'apparaît qu'une fois par équipe et par rôle : même licence, sinon même nom (plusieurs Pass Rugby1 possibles).
drop index if exists public.team_roster_unique_licence;
drop index if exists public.team_roster_unique_name;
create unique index team_roster_unique_licence on public.team_roster (team_id, kind, licence) where licence <> '' and licence <> 'PASS RUGBY1';
create unique index team_roster_unique_name on public.team_roster (team_id, kind, lower(last_name), lower(first_name)) where licence = '' or licence = 'PASS RUGBY1';

alter table public.team_roster enable row level security;

-- Le responsable de l'équipe et l'administrateur gèrent l'effectif ; l'organisateur d'un tournoi où l'équipe est inscrite le lit.
drop policy if exists roster_select on public.team_roster;
create policy roster_select on public.team_roster for select to authenticated
  using (
    public.is_admin() or public.is_team_manager(team_id)
    or exists (
      select 1 from public.registrations r
      where r.team_id = team_roster.team_id and public.has_tournament_role(r.tournament_id, array['organizer'])
    )
  );
drop policy if exists roster_write on public.team_roster;
create policy roster_write on public.team_roster for all to authenticated
  using (public.is_admin() or public.is_team_manager(team_id))
  with check (public.is_admin() or public.is_team_manager(team_id));

grant select, insert, update, delete on public.team_roster to authenticated;
