-- ---------------------------------------------------------------------------
-- Signatures dessinées au doigt.
-- 1) Feuille de match d'équipe : signée par le responsable de l'équipe.
-- 2) Match : signé par le capitaine de chaque équipe et par l'arbitre.
-- Les tracés sont privés : seul un repère « signé » figure dans le journal public.
-- ---------------------------------------------------------------------------

-- 1) Signature du responsable sur la feuille : { strokes, width, height, signed_at, content_hash }.
-- content_hash identifie le contenu signé : modifier la feuille après coup rend la signature caduque.
alter table public.match_sheets add column if not exists signature jsonb check (signature is null or jsonb_typeof(signature) = 'object');

-- 2) Signatures d'un match : une par signataire, remplaçable (le score signé est conservé).
create table if not exists public.match_signatures (
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  /** Identifiant du match dans le programme (« M3 »…). */
  match_id text not null,
  /** home : capitaine de l'équipe 1 ; away : capitaine de l'équipe 2 ; referee : arbitre. */
  role text not null check (role in ('home', 'away', 'referee')),
  /** Traits : liste de tracés, chaque tracé étant une liste de points [x, y]. */
  strokes jsonb not null check (jsonb_typeof(strokes) = 'array'),
  width int not null check (width > 0),
  height int not null check (height > 0),
  /** Score au moment de la signature. */
  score_home int not null check (score_home >= 0),
  score_away int not null check (score_away >= 0),
  signed_at timestamptz not null,
  signed_by uuid default auth.uid() references public.profiles (id),
  primary key (tournament_id, match_id, role)
);

alter table public.match_signatures enable row level security;

-- Administrateur, organisateur et table de marque du tournoi : lecture, ajout et remplacement. Jamais de suppression, jamais public.
drop policy if exists signatures_select on public.match_signatures;
create policy signatures_select on public.match_signatures for select to authenticated
  using (public.is_admin() or public.has_tournament_role(tournament_id, array['organizer', 'scorer']));
drop policy if exists signatures_insert on public.match_signatures;
create policy signatures_insert on public.match_signatures for insert to authenticated
  with check (signed_by = auth.uid() and (public.is_admin() or public.has_tournament_role(tournament_id, array['organizer', 'scorer'])));
drop policy if exists signatures_update on public.match_signatures;
create policy signatures_update on public.match_signatures for update to authenticated
  using (public.is_admin() or public.has_tournament_role(tournament_id, array['organizer', 'scorer']))
  with check (public.is_admin() or public.has_tournament_role(tournament_id, array['organizer', 'scorer']));

grant select, insert, update on public.match_signatures to authenticated;
