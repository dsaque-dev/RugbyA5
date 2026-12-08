-- Jour souhaité (samedi ou dimanche) pour accueillir le tournoi, en plus de la demi-journée.
alter table public.hosting_offers add column if not exists preferred_day text check (preferred_day in ('saturday', 'sunday'));
