-- ---------------------------------------------------------------------------
-- Feuilles de match : la liste des joueurs d'une équipe pour un tournoi.
-- Remplie par le responsable d'équipe avant le tournoi, vérifiée par le club organisateur.
-- Données personnelles (noms, licences) : jamais publiques.
-- ---------------------------------------------------------------------------
create table if not exists public.match_sheets (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  team_id uuid not null references public.teams (id) on delete cascade,
  /** Joueurs, 11 au maximum : [{ "last_name": "", "first_name": "", "licence": "", "minor": false, "captain": false }] */
  players jsonb not null default '[]' check (jsonb_typeof(players) = 'array'),
  /** Les deux arbitres de l'équipe : [{ "last_name": "", "first_name": "", "licence": "", "trained": true }] */
  referees jsonb not null default '[]' check (jsonb_typeof(referees) = 'array'),
  /** L'entraîneur présent le jour du tournoi : { "last_name": "", "first_name": "", "licence": "", "qualification": "D" | "ECF" | "" } */
  coach jsonb not null default '{}' check (jsonb_typeof(coach) = 'object'),
  status text not null default 'draft' check (status in ('draft', 'submitted', 'verified')),
  verified_by uuid references public.profiles (id),
  verified_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (tournament_id, team_id)
);

-- Relançable : une première version de la table n'avait que les joueurs.
alter table public.match_sheets add column if not exists referees jsonb not null default '[]' check (jsonb_typeof(referees) = 'array');
alter table public.match_sheets add column if not exists coach jsonb not null default '{}' check (jsonb_typeof(coach) = 'object');

/** Date de mise à jour automatique ; qui a vérifié et quand, fixé par le serveur. */
create or replace function public.match_sheets_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.updated_at := now();
  if new.status = 'verified' then
    if tg_op = 'INSERT' or old.status <> 'verified' then
      new.verified_by := auth.uid();
      new.verified_at := now();
    else
      new.verified_by := old.verified_by;
      new.verified_at := old.verified_at;
    end if;
  else
    new.verified_by := null;
    new.verified_at := null;
  end if;
  return new;
end $$;

drop trigger if exists match_sheets_guard on public.match_sheets;
create trigger match_sheets_guard before insert or update on public.match_sheets
  for each row execute function public.match_sheets_guard();

/** L'équipe est inscrite (ou acceptée) à ce tournoi. */
create or replace function public.team_registered(t uuid, team uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.registrations where tournament_id = t and team_id = team and status in ('registered', 'accepted'))
$$;

alter table public.match_sheets enable row level security;

-- Lecture : le responsable de l'équipe, l'administrateur, l'organisateur et la table de marque du tournoi.
drop policy if exists sheets_select on public.match_sheets;
create policy sheets_select on public.match_sheets for select to authenticated
  using (public.is_admin() or public.has_tournament_role(tournament_id, array['organizer', 'scorer']) or public.is_team_manager(team_id));

-- Le responsable crée la feuille d'une équipe inscrite (brouillon ou envoyée, jamais vérifiée) ; l'organisateur peut aussi la créer.
drop policy if exists sheets_insert on public.match_sheets;
create policy sheets_insert on public.match_sheets for insert to authenticated
  with check (
    public.is_admin() or public.has_tournament_role(tournament_id, array['organizer'])
    or (public.is_team_manager(team_id) and status in ('draft', 'submitted') and public.team_registered(tournament_id, team_id))
  );

-- Le responsable modifie tant que la feuille n'est pas vérifiée ; l'organisateur corrige, vérifie ou rouvre la feuille.
drop policy if exists sheets_update on public.match_sheets;
create policy sheets_update on public.match_sheets for update to authenticated
  using (public.is_admin() or public.has_tournament_role(tournament_id, array['organizer']) or (public.is_team_manager(team_id) and status <> 'verified'))
  with check (public.is_admin() or public.has_tournament_role(tournament_id, array['organizer']) or (public.is_team_manager(team_id) and status <> 'verified'));

drop policy if exists sheets_delete on public.match_sheets;
create policy sheets_delete on public.match_sheets for delete to authenticated
  using (public.is_admin() or public.has_tournament_role(tournament_id, array['organizer']));

grant select, insert, update, delete on public.match_sheets to authenticated;
grant execute on function public.team_registered(uuid, uuid) to authenticated;
