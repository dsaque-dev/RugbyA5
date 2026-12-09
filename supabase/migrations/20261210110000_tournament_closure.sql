-- Clôture d'un tournoi par l'organisateur, validation des résultats par l'administrateur.
alter table public.tournaments
  add column if not exists closed_at timestamptz,
  add column if not exists closed_by uuid references public.profiles (id),
  add column if not exists results_validated_at timestamptz;

/** Seul l'administrateur valide les résultats (l'organisateur peut modifier le tournoi, pas cette colonne). */
create or replace function public.tournaments_validation_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.results_validated_at is distinct from old.results_validated_at and not public.is_admin() then
    raise exception 'La validation des résultats est réservée à l''administrateur';
  end if;
  return new;
end $$;

drop trigger if exists tournaments_validation_guard on public.tournaments;
create trigger tournaments_validation_guard before update of results_validated_at on public.tournaments
  for each row execute function public.tournaments_validation_guard();

/** L'organisateur (ou l'administrateur) clôture le tournoi : les résultats attendent la validation de l'administrateur. */
create or replace function public.close_tournament(p_tournament uuid) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not (public.is_admin() or public.has_tournament_role(p_tournament, array['organizer'])) then
    raise exception 'Réservé à l''organisateur du tournoi';
  end if;
  update public.tournaments
    set closed_at = coalesce(closed_at, now()), closed_by = coalesce(closed_by, auth.uid())
    where id = p_tournament;
  return null;
end $$;

/** Rouvre un tournoi clôturé ; une fois les résultats validés, seul l'administrateur le peut. */
create or replace function public.reopen_tournament(p_tournament uuid) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not (public.is_admin() or public.has_tournament_role(p_tournament, array['organizer'])) then
    raise exception 'Réservé à l''organisateur du tournoi';
  end if;
  if not public.is_admin() and exists (select 1 from public.tournaments where id = p_tournament and results_validated_at is not null) then
    return 'Les résultats sont déjà validés : demande à l''administrateur de rouvrir le tournoi.';
  end if;
  update public.tournaments set closed_at = null, closed_by = null, results_validated_at = null where id = p_tournament;
  return null;
end $$;

/** Administrateur : valide les résultats (clôture le tournoi s'il ne l'était pas). */
create or replace function public.validate_results(p_tournament uuid) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'Réservé aux administrateurs';
  end if;
  update public.tournaments
    set closed_at = coalesce(closed_at, now()), closed_by = coalesce(closed_by, auth.uid()), results_validated_at = now()
    where id = p_tournament;
  return null;
end $$;

revoke all on function public.close_tournament(uuid) from public;
revoke all on function public.reopen_tournament(uuid) from public;
revoke all on function public.validate_results(uuid) from public;
grant execute on function public.close_tournament(uuid) to authenticated;
grant execute on function public.reopen_tournament(uuid) to authenticated;
grant execute on function public.validate_results(uuid) to authenticated;
