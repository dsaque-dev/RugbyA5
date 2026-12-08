-- Rugby à 5 IDF : structure initiale.
-- Principe : toute table a la sécurité au niveau des lignes (RLS) et les accès sont ouverts explicitement.

-- ---------------------------------------------------------------------------
-- Profils (un par utilisateur de Supabase Auth)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '',
  created_at timestamptz not null default now()
);

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', ''));
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Clubs (liste officielle, chargée par l'administrateur)
-- ---------------------------------------------------------------------------
create table public.clubs (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Saisons (2026/2027, 2027/2028…) : calendrier, classement régional et candidatures sont rattachés à une saison
-- ---------------------------------------------------------------------------
create table public.seasons (
  id uuid primary key default gen_random_uuid(),
  label text not null unique,
  starts_on date not null,
  ends_on date not null check (ends_on > starts_on),
  /** Date limite des candidatures des clubs pour accueillir un tournoi (fin septembre). */
  hosting_offers_close_on date,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Calendrier : une date de la saison = un week-end réservé à la construction de la saison
-- (D1 à D10 pour les opens, F1 à F6 pour les férias, et la finale régionale, en 2026/2027)
-- ---------------------------------------------------------------------------
create table public.season_dates (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references public.seasons (id) on delete cascade,
  /** open, féria, ou finale régionale (toutes les catégories sur le même lieu). */
  kind text not null check (kind in ('open', 'feria', 'final')),
  round_number int not null check (round_number > 0),
  /** Samedi du week-end. */
  weekend_start date not null check (extract(isodow from weekend_start) = 6),
  created_at timestamptz not null default now(),
  unique (season_id, kind, round_number),
  check (kind <> 'final' or round_number = 1)
);

-- ---------------------------------------------------------------------------
-- Tournois : créés à l'attribution d'une date à un club, avec la demi-journée choisie (modifiable)
-- ---------------------------------------------------------------------------
create table public.tournaments (
  id uuid primary key default gen_random_uuid(),
  season_date_id uuid not null references public.season_dates (id),
  /** Open et finale : une catégorie par tournoi ; féria : toutes les catégories ensemble (vide). */
  category text check (category in ('OPEN_M', 'P35', 'MIXTE', 'M35', 'M50', 'OPEN_F')),
  name text not null,
  /** Jour (samedi ou dimanche du week-end de la date) et demi-journée. */
  date date not null,
  half_day text not null check (half_day in ('morning', 'afternoon')),
  format_key text not null,
  host_club_id uuid references public.clubs (id),
  max_teams int not null check (max_teams between 3 and 16),
  registration_opens_at timestamptz,
  registration_closes_at timestamptz,
  half_minutes int not null default 7 check (half_minutes between 3 and 10),
  transition_minutes int not null default 2 check (transition_minutes >= 0),
  start_minutes int not null default 585 check (start_minutes between 0 and 1439),
  /** Équipes et affectation aux poules, quand le tournoi est composé. */
  setup jsonb,
  /** Visible par le public (planning, scores, classements). */
  published boolean not null default false,
  created_by uuid default auth.uid() references public.profiles (id),
  created_at timestamptz not null default now(),
  check (registration_closes_at is null or registration_opens_at is null or registration_closes_at > registration_opens_at)
);

create function public.tournaments_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  d public.season_dates;
begin
  select * into d from public.season_dates where id = new.season_date_id;
  if d.kind = 'feria' and new.category is not null then
    raise exception 'Une féria réunit toutes les catégories : pas de catégorie';
  end if;
  if d.kind <> 'feria' and new.category is null then
    raise exception 'Un open ou une finale a une catégorie';
  end if;
  if new.date not between d.weekend_start and d.weekend_start + 1 then
    raise exception 'Le tournoi doit avoir lieu le week-end de sa date (% ou le lendemain)', d.weekend_start;
  end if;
  return new;
end $$;

create trigger tournaments_guard before insert or update of season_date_id, category, date on public.tournaments
  for each row execute function public.tournaments_guard();

-- ---------------------------------------------------------------------------
-- Rôles : admin (global), organizer et scorer (par tournoi). Le responsable d'équipe se déduit de teams.manager_id.
-- ---------------------------------------------------------------------------
create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null check (role in ('admin', 'organizer', 'scorer')),
  tournament_id uuid references public.tournaments (id) on delete cascade,
  created_at timestamptz not null default now(),
  check ((role = 'admin') = (tournament_id is null)),
  unique nulls not distinct (user_id, role, tournament_id)
);

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_roles where user_id = auth.uid() and role = 'admin')
$$;

create function public.has_tournament_role(t uuid, roles text[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.user_roles
    where user_id = auth.uid() and tournament_id = t and role = any (roles)
  )
$$;

-- ---------------------------------------------------------------------------
-- Équipes (créées par leur responsable)
-- ---------------------------------------------------------------------------
/** Une équipe : un nom, une catégorie et le club porteur (qui fournit le code club). Un club a plusieurs équipes, une par catégorie. */
create table public.teams (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id),
  name text not null check (length(trim(name)) > 0),
  category text not null check (category in ('OPEN_M', 'P35', 'MIXTE', 'M35', 'M50', 'OPEN_F')),
  manager_id uuid not null default auth.uid() references public.profiles (id),
  created_at timestamptz not null default now()
);

create unique index teams_unique_name on public.teams (club_id, category, lower(name));

create function public.teams_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and not public.is_admin()
     and (new.manager_id is distinct from old.manager_id or new.club_id is distinct from old.club_id) then
    raise exception 'Le responsable et le club ne sont modifiables que par l''administrateur';
  end if;
  return new;
end $$;

create trigger teams_guard before update on public.teams
  for each row execute function public.teams_guard();

-- ---------------------------------------------------------------------------
-- Classement régional : par saison et par catégorie, calculé après chaque tournoi open (écrit par l'administrateur)
-- ---------------------------------------------------------------------------
create table public.regional_rankings (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references public.seasons (id) on delete cascade,
  category text not null check (category in ('OPEN_M', 'P35', 'MIXTE', 'M35', 'M50', 'OPEN_F')),
  team_id uuid not null references public.teams (id) on delete cascade,
  rank int not null check (rank > 0),
  points numeric not null default 0,
  /** Dernier tournoi pris en compte dans ce classement. */
  after_tournament_id uuid references public.tournaments (id) on delete set null,
  computed_at timestamptz not null default now(),
  unique (season_id, category, team_id)
);

-- ---------------------------------------------------------------------------
-- Représentants de clubs et candidatures pour accueillir un tournoi
-- ---------------------------------------------------------------------------
create table public.club_members (
  user_id uuid not null references public.profiles (id) on delete cascade,
  club_id uuid not null references public.clubs (id) on delete cascade,
  primary key (user_id, club_id)
);

create function public.is_club_member(c uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.club_members where user_id = auth.uid() and club_id = c)
$$;

create table public.hosting_offers (
  id uuid primary key default gen_random_uuid(),
  season_date_id uuid not null references public.season_dates (id) on delete cascade,
  club_id uuid not null references public.clubs (id) on delete cascade,
  /** Catégorie proposée (open et finale) ; vide pour une féria. */
  category text check (category in ('OPEN_M', 'P35', 'MIXTE', 'M35', 'M50', 'OPEN_F')),
  /** Demi-journée souhaitée : l'administrateur la fixe à l'attribution. */
  preferred_half_day text check (preferred_half_day in ('morning', 'afternoon')),
  note text not null default '',
  status text not null default 'proposed' check (status in ('proposed', 'accepted', 'declined')),
  proposed_by uuid not null default auth.uid() references public.profiles (id),
  created_at timestamptz not null default now()
);

/** Les candidatures sont ouvertes jusqu'à la date limite de la saison (fin septembre). */
create function public.hosting_offers_open(season_date uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.season_dates d join public.seasons s on s.id = d.season_id
    where d.id = season_date and s.hosting_offers_close_on is not null and s.hosting_offers_close_on >= current_date
  )
$$;

/** Fonctions d'aide pour les règles croisées (évitent les boucles entre règles de deux tables). */
create function public.is_team_manager(team uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.teams where id = team and manager_id = auth.uid())
$$;

-- ---------------------------------------------------------------------------
-- Inscriptions : l'heure est fixée par le serveur et ne change jamais (critère en cas de trop d'équipes)
-- ---------------------------------------------------------------------------
create table public.registrations (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  team_id uuid not null references public.teams (id) on delete cascade,
  /** Catégorie jouée ce jour-là : celle de l'équipe, modifiable par l'organisateur en féria (ex. équipe mixte sans ses deux joueuses). */
  category text not null check (category in ('OPEN_M', 'P35', 'MIXTE', 'M35', 'M50', 'OPEN_F')),
  registered_at timestamptz not null default clock_timestamp(),
  status text not null default 'registered' check (status in ('registered', 'accepted', 'waiting', 'declined')),
  unique (tournament_id, team_id)
);

create function public.registrations_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  team_category text;
  t_category text;
  t_kind text;
begin
  if tg_op = 'INSERT' then
    new.registered_at := clock_timestamp();
    select category into team_category from public.teams where id = new.team_id;
    new.category := team_category;
  else
    if new.registered_at is distinct from old.registered_at
       or new.tournament_id is distinct from old.tournament_id
       or new.team_id is distinct from old.team_id then
      raise exception 'Heure, tournoi et équipe d''une inscription ne sont pas modifiables';
    end if;
  end if;
  -- Open et finale : la catégorie jouée est celle du tournoi. Féria : toutes catégories acceptées.
  select t.category, d.kind into t_category, t_kind
  from public.tournaments t join public.season_dates d on d.id = t.season_date_id
  where t.id = new.tournament_id;
  if t_kind <> 'feria' and new.category is distinct from t_category then
    raise exception 'Ce tournoi est réservé à la catégorie %', t_category;
  end if;
  return new;
end $$;

create trigger registrations_guard before insert or update on public.registrations
  for each row execute function public.registrations_guard();

/** L'équipe est inscrite à un tournoi où l'utilisateur est organisateur ou table de marque. */
create function public.team_in_my_tournament(team uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.registrations r
    where r.team_id = team and public.has_tournament_role(r.tournament_id, array['organizer', 'scorer'])
  )
$$;

/** Les inscriptions sont ouvertes entre les deux horaires du tournoi. */
create function public.registration_open(t uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.tournaments
    where id = t
      and (registration_opens_at is null or registration_opens_at <= clock_timestamp())
      and registration_closes_at is not null and registration_closes_at > clock_timestamp()
  )
$$;

-- ---------------------------------------------------------------------------
-- Journal des événements d'un tournoi : ajout seul
-- ---------------------------------------------------------------------------
create table public.tournament_events (
  id uuid primary key,
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  event jsonb not null,
  at timestamptz not null,
  created_by uuid default auth.uid() references public.profiles (id),
  received_at timestamptz not null default now()
);
create index tournament_events_by_tournament on public.tournament_events (tournament_id, at);

-- ===========================================================================
-- Sécurité au niveau des lignes
-- ===========================================================================
alter table public.profiles enable row level security;
alter table public.clubs enable row level security;
alter table public.seasons enable row level security;
alter table public.season_dates enable row level security;
alter table public.regional_rankings enable row level security;
alter table public.club_members enable row level security;
alter table public.hosting_offers enable row level security;
alter table public.tournaments enable row level security;
alter table public.user_roles enable row level security;
alter table public.teams enable row level security;
alter table public.registrations enable row level security;
alter table public.tournament_events enable row level security;

-- Profils : chacun voit et modifie le sien ; l'administrateur voit tout.
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- Clubs : lisibles par tous, gérés par l'administrateur.
create policy clubs_select on public.clubs for select to anon, authenticated using (true);
create policy clubs_admin on public.clubs for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Saisons et classement régional : lisibles par tous, écrits par l'administrateur.
create policy seasons_select on public.seasons for select to anon, authenticated using (true);
create policy seasons_admin on public.seasons for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy season_dates_select on public.season_dates for select to anon, authenticated using (true);
create policy season_dates_admin on public.season_dates for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy rankings_select on public.regional_rankings for select to anon, authenticated using (true);
create policy rankings_admin on public.regional_rankings for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Représentants de clubs : gérés par l'administrateur ; chacun voit ses appartenances.
create policy club_members_select on public.club_members for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
create policy club_members_admin on public.club_members for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Candidatures : un représentant propose pour son club avant la date limite ; l'administrateur répond.
create policy offers_select on public.hosting_offers for select to authenticated
  using (public.is_admin() or public.is_club_member(club_id));
create policy offers_insert on public.hosting_offers for insert to authenticated
  with check (
    status = 'proposed' and proposed_by = auth.uid()
    and public.is_club_member(club_id) and public.hosting_offers_open(season_date_id)
  );
create policy offers_update on public.hosting_offers for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy offers_delete on public.hosting_offers for delete to authenticated
  using (public.is_admin() or (public.is_club_member(club_id) and status = 'proposed' and public.hosting_offers_open(season_date_id)));

-- Tournois : publics une fois publiés ; l'administrateur et l'organisateur voient et modifient les leurs.
create policy tournaments_select on public.tournaments for select to anon, authenticated
  using (published or public.is_admin() or public.has_tournament_role(id, array['organizer', 'scorer']));
create policy tournaments_insert on public.tournaments for insert to authenticated
  with check (public.is_admin());
create policy tournaments_update on public.tournaments for update to authenticated
  using (public.is_admin() or public.has_tournament_role(id, array['organizer']))
  with check (public.is_admin() or public.has_tournament_role(id, array['organizer']));
create policy tournaments_delete on public.tournaments for delete to authenticated
  using (public.is_admin());

-- Rôles : visibles par leur titulaire, gérés par l'administrateur.
create policy user_roles_select on public.user_roles for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
create policy user_roles_admin on public.user_roles for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Équipes : le responsable gère les siennes ; l'administrateur et les organisateurs des tournois où elle est inscrite les voient.
create policy teams_select on public.teams for select to authenticated
  using (
    manager_id = auth.uid() or public.is_admin() or public.team_in_my_tournament(id)
  );
create policy teams_insert on public.teams for insert to authenticated
  with check (manager_id = auth.uid() or public.is_admin());
create policy teams_update on public.teams for update to authenticated
  using (manager_id = auth.uid() or public.is_admin())
  with check (manager_id = auth.uid() or public.is_admin());
create policy teams_delete on public.teams for delete to authenticated
  using (public.is_admin());

-- Inscriptions : un responsable inscrit son équipe pendant la période ouverte ; l'organisateur change le statut.
create policy registrations_select on public.registrations for select to authenticated
  using (
    public.is_admin()
    or public.has_tournament_role(tournament_id, array['organizer'])
    or public.is_team_manager(team_id)
  );
create policy registrations_insert on public.registrations for insert to authenticated
  with check (
    status = 'registered'
    and public.is_team_manager(team_id)
    and public.registration_open(tournament_id)
  );
create policy registrations_update on public.registrations for update to authenticated
  using (public.is_admin() or public.has_tournament_role(tournament_id, array['organizer']))
  with check (public.is_admin() or public.has_tournament_role(tournament_id, array['organizer']));
create policy registrations_delete on public.registrations for delete to authenticated
  using (public.is_admin());

-- Journal : lecture publique pour un tournoi publié ; ajout par l'administrateur, l'organisateur et la table de marque ; jamais de modification.
create policy events_select on public.tournament_events for select to anon, authenticated
  using (
    exists (select 1 from public.tournaments t where t.id = tournament_id and t.published)
    or public.is_admin() or public.has_tournament_role(tournament_id, array['organizer', 'scorer'])
  );
create policy events_insert on public.tournament_events for insert to authenticated
  with check (
    created_by = auth.uid()
    and (public.is_admin() or public.has_tournament_role(tournament_id, array['organizer', 'scorer']))
  );

-- ===========================================================================
-- Droits d'accès à l'API (rien n'est ouvert automatiquement)
-- ===========================================================================
grant usage on schema public to anon, authenticated;

grant select on public.clubs, public.seasons, public.season_dates, public.regional_rankings, public.tournaments, public.tournament_events to anon;

grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.clubs, public.seasons, public.season_dates, public.regional_rankings, public.club_members,
  public.hosting_offers, public.tournaments, public.user_roles, public.teams to authenticated;
grant select, insert, update, delete on public.registrations to authenticated;
grant select, insert on public.tournament_events to authenticated;

grant execute on function public.is_admin(), public.has_tournament_role(uuid, text[]), public.registration_open(uuid),
  public.is_team_manager(uuid), public.team_in_my_tournament(uuid), public.is_club_member(uuid), public.hosting_offers_open(uuid)
  to anon, authenticated;
