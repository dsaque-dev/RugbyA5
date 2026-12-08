-- Lieu du tournoi (terrain, adresse), renseigné par l'administrateur ou le club organisateur ; public s'il est connu.
alter table public.tournaments add column if not exists venue text check (venue is null or length(venue) <= 200);
