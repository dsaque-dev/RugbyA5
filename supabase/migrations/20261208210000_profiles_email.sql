-- E-mail dans le profil : l'administrateur rattache un utilisateur à un club (représentant) à partir de son e-mail.
alter table public.profiles add column if not exists email text not null default '';

update public.profiles p set email = u.email from auth.users u where u.id = p.id and p.email = '';

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name, email)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', ''), coalesce(new.email, ''))
  on conflict (id) do update set email = excluded.email;
  return new;
end $$;
