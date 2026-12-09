-- Gestion des comptes par l'administrateur : liste avec dernière connexion, rôle d'administrateur, renommage, suppression.

drop policy if exists profiles_update_admin on public.profiles;
create policy profiles_update_admin on public.profiles for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

/** Comptes avec leur dernière connexion (donnée de l'authentification, non lisible directement). */
create or replace function public.admin_accounts()
returns table (id uuid, email text, display_name text, created_at timestamptz, last_sign_in_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'Réservé aux administrateurs';
  end if;
  return query
    select p.id, p.email, p.display_name, p.created_at, u.last_sign_in_at
    from public.profiles p left join auth.users u on u.id = p.id
    order by p.created_at desc;
end $$;

/** Donne ou retire le rôle d'administrateur. Renvoie un message d'erreur, ou null. */
create or replace function public.set_admin(p_user uuid, p_admin boolean) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'Réservé aux administrateurs';
  end if;
  if p_admin then
    insert into public.user_roles (user_id, role) values (p_user, 'admin') on conflict do nothing;
    return null;
  end if;
  if p_user = auth.uid() then
    return 'Tu ne peux pas retirer ton propre rôle : demande à un autre administrateur.';
  end if;
  if (select count(*) from public.user_roles where role = 'admin' and user_id <> p_user) = 0 then
    return 'Il doit rester au moins un administrateur.';
  end if;
  delete from public.user_roles where user_id = p_user and role = 'admin';
  return null;
end $$;

/** Supprime un compte (et ses rôles et rattachements). Refusé s'il gère des équipes ou a laissé des données. */
create or replace function public.delete_account(p_user uuid) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'Réservé aux administrateurs';
  end if;
  if p_user = auth.uid() then
    return 'Tu ne peux pas supprimer ton propre compte.';
  end if;
  if exists (select 1 from public.user_roles where user_id = p_user and role = 'admin')
     and (select count(*) from public.user_roles where role = 'admin' and user_id <> p_user) = 0 then
    return 'Il doit rester au moins un administrateur.';
  end if;
  delete from auth.users where id = p_user;
  return null;
exception when foreign_key_violation then
  return 'Ce compte gère des équipes ou a créé des données (candidatures, feuilles, signatures) : retire-lui ses rôles et ses rattachements plutôt que de le supprimer.';
end $$;

revoke all on function public.admin_accounts() from public;
revoke all on function public.set_admin(uuid, boolean) from public;
revoke all on function public.delete_account(uuid) from public;
grant execute on function public.admin_accounts() to authenticated;
grant execute on function public.set_admin(uuid, boolean) to authenticated;
grant execute on function public.delete_account(uuid) to authenticated;
