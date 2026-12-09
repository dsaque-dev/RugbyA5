-- Le statut d'une inscription (à traiter, retenue, liste d'attente, refusée) est réservé à l'administrateur :
-- l'organisateur garde la modification de la catégorie jouée en féria, mais ne peut pas favoriser ses propres équipes.
create or replace function public.registrations_status_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status is distinct from old.status and not public.is_admin() then
    raise exception 'Le statut des inscriptions est réservé à l''administrateur';
  end if;
  return new;
end $$;

drop trigger if exists registrations_status_guard on public.registrations;
create trigger registrations_status_guard before update of status on public.registrations
  for each row execute function public.registrations_status_guard();
