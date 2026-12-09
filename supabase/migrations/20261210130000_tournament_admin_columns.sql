-- L'organisateur compose et fait jouer son tournoi (programme, équipes, lieu, horaires) ;
-- le cadre du tournoi (date, club, publication, inscriptions) reste à l'administrateur.
create or replace function public.tournaments_admin_columns_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Sans utilisateur connecté (console SQL, service) : pas de restriction ; les visiteurs sont déjà bloqués par RLS.
  if auth.uid() is not null and not public.is_admin() then
    raise exception 'Le cadre du tournoi (date, club, publication, inscriptions) est réservé à l''administrateur';
  end if;
  return new;
end $$;

drop trigger if exists tournaments_admin_columns_guard on public.tournaments;
create trigger tournaments_admin_columns_guard
  before update of name, date, half_day, host_club_id, max_teams, registration_opens_at, registration_closes_at, published, season_date_id, category
  on public.tournaments
  for each row
  when (
    new.name is distinct from old.name or new.date is distinct from old.date or new.half_day is distinct from old.half_day
    or new.host_club_id is distinct from old.host_club_id or new.max_teams is distinct from old.max_teams
    or new.registration_opens_at is distinct from old.registration_opens_at
    or new.registration_closes_at is distinct from old.registration_closes_at
    or new.published is distinct from old.published
    or new.season_date_id is distinct from old.season_date_id or new.category is distinct from old.category
  )
  execute function public.tournaments_admin_columns_guard();
