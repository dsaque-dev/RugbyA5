-- Classement régional 2026/2027 après la date D4 (« classement général post D4 » de la ligue, PDF des résultats D4).
-- Remplace les totaux D3 : met à jour regional_base (totaux officiels) et regional_rankings, crée les clubs et équipes nouveaux.
-- Relançable sans doublon. Vérifié : barème 6-5-4-3-2-1 puis 1 point, tri points / différence d'essais / essais.
begin;

create or replace function pg_temp.norm(t text) returns text language sql immutable as
  $$ select translate(lower(t), 'àâäéèêëîïôöùûüç', 'aaaeeeeiioouuuc') $$;

insert into public.clubs (code, name)
select v.code, v.name from (values
  ('PROV-AS-MEUDON', 'AS Meudon'),
  ('PROV-RCC-78', 'RCC 78'),
  ('PROV-RC-COURBEVOIE', 'RC Courbevoie'),
  ('PROV-RC-ACHERES', 'RC Achères')
) as v(code, name)
where not exists (select 1 from public.clubs c where pg_temp.norm(c.name) = pg_temp.norm(v.name))
on conflict (code) do nothing;

insert into public.teams (club_id, name, category, manager_id)
select c.id, v.team, v.category, (select p.id from public.profiles p order by p.created_at limit 1)
from (values
  ('RCP XV', 'Les Tuches', 'OPEN_F'),
  ('AS Meudon', 'Meudon R5', 'P35'),
  ('RCC 78', 'CinqGlands', 'P35'),
  ('Saint Cyr Olympique Rugby', 'Casoars 2', 'P35'),
  ('RCS Bretigny', 'Bretouch 2', 'M35'),
  ('RC Achères', 'Rhino''s', 'MIXTE'),
  ('RC Courbevoie', 'Vrillés', 'OPEN_M'),
  ('AAS Fresnes Rugby', 'Red Blue', 'OPEN_M'),
  ('Racing 92', 'Racing 92 n°2', 'OPEN_M')
) as v(club, team, category)
join public.clubs c on pg_temp.norm(c.name) = pg_temp.norm(v.club)
where (select count(*) from public.profiles) > 0
on conflict do nothing;

create temp table d4 on commit drop as
select s.id as season_id, t.id as team_id, v.category, v.rank, v.points, v.tries_diff, v.tries, v.participations
from (values
  ('Antony Métro 92', 'AMazones 92', 'OPEN_F', 1, 18, 80, 84, 3),
  ('PORC', 'Five Cochères', 'OPEN_F', 2, 13, -5, 30, 3),
  ('RCSO', 'Comètes', 'OPEN_F', 3, 9, -41, 17, 3),
  ('RCE', 'Padawans', 'OPEN_F', 4, 8, -8, 19, 2),
  ('RCP XV', 'Les Tuches', 'OPEN_F', 5, 5, 1, 12, 1),
  ('Antony Métro 92', 'AMazones Family', 'OPEN_F', 6, 3, 1, 12, 1),
  ('AAS Fresnes Rugby', 'Red-Blue', 'OPEN_F', 7, 1, -28, 2, 1),
  ('RCP XV', 'Les Tuches', 'P35', 1, 18, 57, 65, 3),
  ('Puteaux', 'Cougarachas', 'P35', 2, 14, 26, 48, 3),
  ('ACBB Boulogne-Billancourt', 'Super 5', 'P35', 3, 7, 19, 34, 2),
  ('CSM Gennevillois', 'Jurassik Pack', 'P35', 4, 7, -3, 38, 3),
  ('RCVMS', 'Cherry''s', 'P35', 5, 5, 18, 24, 1),
  ('MLSGP', 'MLSGP Five', 'P35', 6, 4, -4, 12, 1),
  ('Saint Cyr Olympique Rugby', 'Casoars', 'P35', 7, 4, -30, 19, 2),
  ('AS Meudon', 'Meudon R5', 'P35', 8, 1, 9, 20, 1),
  ('RCC 78', 'CinqGlands', 'P35', 9, 1, -3, 15, 1),
  ('RAC Rugby', 'VRAC', 'P35', 10, 1, -11, 11, 1),
  ('CSM Gennevillois', 'Jurassik Pack 2', 'P35', 11, 1, -31, 3, 1),
  ('Saint Cyr Olympique Rugby', 'Casoars 2', 'P35', 12, 1, -37, 2, 1),
  ('URC78', 'Phoenix', 'M35', 1, 15, 32, 71, 4),
  ('Clamart Rugby 92', 'Cla''Marre de Toi', 'M35', 2, 15, 7, 67, 4),
  ('Puteaux', 'Cougarachas', 'M35', 3, 12, 34, 40, 2),
  ('US Alfortville Rugby', 'Lion''s Five', 'M35', 4, 12, -8, 47, 4),
  ('COM Bagneux', 'Tontons Brasseurs', 'M35', 5, 9, 16, 37, 3),
  ('RC Versailles', '5 du Lys', 'M35', 6, 8, -24, 40, 4),
  ('RCS Bretigny', 'Bretouch', 'M35', 7, 7, 9, 47, 3),
  ('URC78', 'Phoenix 2', 'M35', 8, 6, 9, 30, 2),
  ('Racing Nanterre Rugby', 'Bachi Bouzouk', 'M35', 9, 4, -9, 35, 3),
  ('Clamart Rugby 92', 'Cla''Marre de Toi 2', 'M35', 10, 2, 0, 10, 1),
  ('RCSO', 'Les Satellites', 'M35', 11, 2, -33, 15, 2),
  ('MLSGP', 'MLSGP Five', 'M35', 12, 1, -1, 14, 1),
  ('US Alfortville Rugby', 'Lion''s Five 2', 'M35', 13, 1, -19, 7, 1),
  ('RCS Bretigny', 'Bretouch 2', 'M35', 14, 1, -23, 3, 1),
  ('RC Versailles', '5 du Lys', 'MIXTE', 1, 23, 77, 96, 4),
  ('RCMASM', 'SwhoBees', 'MIXTE', 2, 21, 84, 112, 4),
  ('RCP XV', 'Les Tuches', 'MIXTE', 3, 14, 44, 67, 3),
  ('RC Vincennes', 'Intouch''ables', 'MIXTE', 4, 11, 23, 56, 3),
  ('RCMASM', 'Hornet''5', 'MIXTE', 5, 7, 30, 42, 2),
  ('ASF Rugby Fontenay-aux-Roses', 'Five N''Roses', 'MIXTE', 6, 7, -14, 66, 4),
  ('Puteaux', 'Cougarachas', 'MIXTE', 7, 5, 5, 30, 2),
  ('COM Bagneux', 'Tontons Brasseurs', 'MIXTE', 8, 4, 3, 22, 1),
  ('ACBB Boulogne-Billancourt', 'Super 5', 'MIXTE', 9, 4, -11, 25, 2),
  ('PUC', 'PUC de Luxe', 'MIXTE', 10, 4, -31, 15, 2),
  ('RCIA', 'Les Grands Ducs', 'MIXTE', 11, 3, -3, 35, 2),
  ('PORC', 'Five Cochères', 'MIXTE', 12, 3, -34, 16, 2),
  ('RO Pantin', 'La Pelloche', 'MIXTE', 13, 3, -59, 19, 3),
  ('RC Achères', 'Rhino''s', 'MIXTE', 14, 1, -10, 7, 1),
  ('RCVMS', 'Les Cherry''s', 'MIXTE', 15, 1, -32, 2, 1),
  ('MLSGP', 'MLSGP Five', 'MIXTE', 16, 1, -34, 5, 1),
  ('RAC Rugby', 'VRAC', 'MIXTE', 17, 1, -37, 7, 1),
  ('RCP XV', 'Les Tuches', 'OPEN_M', 1, 24, 94, 97, 4),
  ('PORC', 'Five Cochères', 'OPEN_M', 2, 13, 0, 56, 4),
  ('Racing 92', 'Racing', 'OPEN_M', 3, 11, -25, 31, 3),
  ('Antony Métro 92', 'Funky Five Bears', 'OPEN_M', 4, 8, -13, 36, 3),
  ('RAC Rugby', 'VRAC', 'OPEN_M', 5, 5, 4, 19, 1),
  ('ACBB Boulogne-Billancourt', 'Super 5', 'OPEN_M', 6, 5, -1, 11, 1),
  ('RC Courbevoie', 'Vrillés', 'OPEN_M', 7, 4, 6, 19, 1),
  ('ASPTT', 'Les Facteurs', 'OPEN_M', 8, 4, 0, 15, 1),
  ('RCP XV', 'Les Tuches 2', 'OPEN_M', 9, 2, 0, 1, 1),
  ('Puteaux', 'Cougarachas', 'OPEN_M', 10, 1, 3, 15, 1),
  ('AAS Fresnes Rugby', 'Red Blue', 'OPEN_M', 11, 1, -9, 12, 1),
  ('US Alfortville Rugby', 'Lion''s Five', 'OPEN_M', 12, 1, -17, 4, 1),
  ('Racing 92', 'Racing 92 n°2', 'OPEN_M', 13, 1, -31, 1, 1)
) as v(club, team, category, rank, points, tries_diff, tries, participations)
join public.seasons s on s.label = '2026/2027'
join public.clubs c on pg_temp.norm(c.name) = pg_temp.norm(v.club)
join public.teams t on t.club_id = c.id and t.category = v.category and pg_temp.norm(t.name) = pg_temp.norm(v.team);

do $$ begin
  if (select count(*) from d4) <> 63 then
    raise exception 'Toutes les équipes du PDF ne sont pas retrouvées : % sur 63', (select count(*) from d4);
  end if;
end $$;

insert into public.regional_base (season_id, category, team_id, points, tries_diff, tries, participations, through_round)
select season_id, category, team_id, points, tries_diff, tries, participations, 4 from d4
on conflict (season_id, category, team_id) do update
  set points = excluded.points, tries_diff = excluded.tries_diff, tries = excluded.tries,
      participations = excluded.participations, through_round = 4;

insert into public.regional_rankings (season_id, category, team_id, rank, points, tries_diff, tries, participations, through_round)
select season_id, category, team_id, rank, points, tries_diff, tries, participations, 4 from d4
on conflict (season_id, category, team_id) do update
  set rank = excluded.rank, points = excluded.points, tries_diff = excluded.tries_diff, tries = excluded.tries,
      participations = excluded.participations, through_round = 4, computed_at = now();

commit;
