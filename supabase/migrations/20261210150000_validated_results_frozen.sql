-- Un tournoi dont les résultats sont validés est figé : seul l'administrateur peut le rouvrir ou y ajouter des scores.

-- A1 : ni la clôture ni son auteur ne changent sans l'administrateur une fois les résultats validés (même par appel direct à l'API).
create or replace function public.tournaments_validation_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.results_validated_at is distinct from old.results_validated_at and not public.is_admin() then
    raise exception 'La validation des résultats est réservée à l''administrateur';
  end if;
  if old.results_validated_at is not null and auth.uid() is not null and not public.is_admin()
     and (new.closed_at is distinct from old.closed_at or new.closed_by is distinct from old.closed_by) then
    raise exception 'Les résultats sont validés : seul l''administrateur peut rouvrir le tournoi';
  end if;
  return new;
end $$;

drop trigger if exists tournaments_validation_guard on public.tournaments;
create trigger tournaments_validation_guard before update of results_validated_at, closed_at, closed_by on public.tournaments
  for each row execute function public.tournaments_validation_guard();

-- A2 : plus de nouveau score dans le journal d'un tournoi validé, sauf pour l'administrateur.
drop policy if exists events_insert on public.tournament_events;
create policy events_insert on public.tournament_events for insert to authenticated
  with check (
    created_by = auth.uid()
    and (
      public.is_admin()
      or (
        public.has_tournament_role(tournament_id, array['organizer', 'scorer'])
        and not exists (select 1 from public.tournaments t where t.id = tournament_id and t.results_validated_at is not null)
      )
    )
  );
