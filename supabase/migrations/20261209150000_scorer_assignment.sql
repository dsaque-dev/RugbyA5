-- Table de marque : l'administrateur ou le club organisateur d'un tournoi désigne les comptes qui saisissent les scores.
-- Fonctions sécurisées (security definer) : l'organisateur ne lit jamais la table des profils, il désigne par e-mail exact.

create or replace function public.assign_scorer(p_tournament uuid, p_email text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid;
begin
  if not (public.is_admin() or public.has_tournament_role(p_tournament, array['organizer'])) then
    raise exception 'Réservé à l''administrateur ou au club organisateur du tournoi' using errcode = '42501';
  end if;
  select id into uid from public.profiles where lower(email) = lower(trim(p_email)) limit 1;
  if uid is null then
    return 'Aucun compte avec cet e-mail : la personne doit d''abord se connecter une fois à l''appli.';
  end if;
  insert into public.user_roles (user_id, role, tournament_id) values (uid, 'scorer', p_tournament)
    on conflict (user_id, role, tournament_id) do nothing;
  return null;
end
$$;

create or replace function public.remove_scorer(p_role uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  t uuid;
begin
  select tournament_id into t from public.user_roles where id = p_role and role = 'scorer';
  if t is null then return; end if;
  if not (public.is_admin() or public.has_tournament_role(t, array['organizer'])) then
    raise exception 'Réservé à l''administrateur ou au club organisateur du tournoi' using errcode = '42501';
  end if;
  delete from public.user_roles where id = p_role;
end
$$;

create or replace function public.tournament_scorers(p_tournament uuid) returns table (role_id uuid, email text)
language sql stable security definer set search_path = '' as $$
  select r.id, p.email
  from public.user_roles r join public.profiles p on p.id = r.user_id
  where r.tournament_id = p_tournament and r.role = 'scorer'
    and (public.is_admin() or public.has_tournament_role(p_tournament, array['organizer']))
  order by p.email
$$;

revoke all on function public.assign_scorer(uuid, text), public.remove_scorer(uuid), public.tournament_scorers(uuid) from public, anon;
grant execute on function public.assign_scorer(uuid, text), public.remove_scorer(uuid), public.tournament_scorers(uuid) to authenticated;
