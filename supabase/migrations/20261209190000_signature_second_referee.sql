-- Deux arbitres par match : le second signe avec le rôle « referee2 » (« referee » devient l'arbitre 1).
alter table public.match_signatures drop constraint if exists match_signatures_role_check;
alter table public.match_signatures add constraint match_signatures_role_check check (role in ('home', 'away', 'referee', 'referee2'));
