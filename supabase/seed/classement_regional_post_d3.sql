-- Classement régional 2026/2027 après la date D3 (documents de résultats de la ligue, "classement général post D3").
-- À lancer une fois dans le SQL Editor, après la migration 20261208150000. Relançable sans doublon.
--
-- Les équipes qui n'existent pas encore sont créées au nom de l'administrateur (premier compte) :
-- leurs vrais responsables pourront les reprendre (l'administrateur peut changer le responsable d'une équipe).
-- Les équipes déjà créées (même club, même catégorie, même nom) sont reprises telles quelles.
-- Le +50 n'a pas de classement : seule la participation compte.

begin;

-- Comparaison de noms sans accents ni majuscules
create or replace function pg_temp.norm(t text) returns text language sql immutable as
  $$ select translate(lower(t), 'àâäéèêëîïôöùûüç', 'aaaeeeeiioouuuc') $$;

insert into public.clubs (code, name)
select v.code, v.name
from (values
  ('PROV-AAS-FRESNES-RUGBY', 'AAS Fresnes Rugby'),
  ('PROV-ACBB-BOULOGNE-BILLANCOURT', 'ACBB Boulogne-Billancourt'),
  ('PROV-ASF-RUGBY-FONTENAY-AUX-ROSES', 'ASF Rugby Fontenay-aux-Roses'),
  ('PROV-ASPTT', 'ASPTT'),
  ('PROV-ANTONY-METRO-92', 'Antony Métro 92'),
  ('PROV-COM-BAGNEUX', 'COM Bagneux'),
  ('PROV-CSM-GENNEVILLOIS', 'CSM Gennevillois'),
  ('PROV-CLAMART-RUGBY-92', 'Clamart Rugby 92'),
  ('PROV-MLSGP', 'MLSGP'),
  ('PROV-PORC', 'PORC'),
  ('PROV-PUC', 'PUC'),
  ('PROV-PUTEAUX', 'Puteaux'),
  ('PROV-RAC-RUGBY', 'RAC Rugby'),
  ('PROV-RC-VERSAILLES', 'RC Versailles'),
  ('PROV-RC-VINCENNES', 'RC Vincennes'),
  ('PROV-RCE', 'RCE'),
  ('PROV-RCIA', 'RCIA'),
  ('PROV-RCMASM', 'RCMASM'),
  ('PROV-RCP-XV', 'RCP XV'),
  ('PROV-RCS-BRETIGNY', 'RCS Bretigny'),
  ('PROV-RCSO', 'RCSO'),
  ('PROV-RCVMS', 'RCVMS'),
  ('PROV-RO-PANTIN', 'RO Pantin'),
  ('PROV-RACING-92', 'Racing 92'),
  ('PROV-RACING-NANTERRE-RUGBY', 'Racing Nanterre Rugby'),
  ('PROV-SAINT-CYR-OLYMPIQUE-RUGBY', 'Saint Cyr Olympique Rugby'),
  ('PROV-URC78', 'URC78'),
  ('PROV-US-ALFORTVILLE-RUGBY', 'US Alfortville Rugby')
) as v(code, name)
where not exists (select 1 from public.clubs c where pg_temp.norm(c.name) = pg_temp.norm(v.name))
on conflict (code) do nothing;

insert into public.teams (club_id, name, category, manager_id)
select c.id, v.team, v.category, (select p.id from public.profiles p order by p.created_at limit 1)
from (values
  ('RCP XV', 'Les Tuches', 'P35'),
  ('Puteaux', 'Cougarachas', 'P35'),
  ('RCVMS', 'Cherry''s', 'P35'),
  ('CSM Gennevillois', 'Jurassik Pack', 'P35'),
  ('MLSGP', 'MLSGP Five', 'P35'),
  ('ACBB Boulogne-Billancourt', 'Super 5', 'P35'),
  ('RAC Rugby', 'VRAC', 'P35'),
  ('Saint Cyr Olympique Rugby', 'Casoars', 'P35'),
  ('CSM Gennevillois', 'Jurassik Pack 2', 'P35'),
  ('Clamart Rugby 92', 'Cla''Marre de Toi', 'M35'),
  ('URC78', 'Phoenix', 'M35'),
  ('COM Bagneux', 'Tontons Brasseurs', 'M35'),
  ('US Alfortville Rugby', 'Lion''s Five', 'M35'),
  ('RC Versailles', '5 du Lys', 'M35'),
  ('Puteaux', 'Cougarachas', 'M35'),
  ('URC78', 'Phoenix 2', 'M35'),
  ('RCS Bretigny', 'Bretouch', 'M35'),
  ('Racing Nanterre Rugby', 'Bachi Bouzouk', 'M35'),
  ('Clamart Rugby 92', 'Cla''Marre de Toi 2', 'M35'),
  ('RCSO', 'Les Satellites', 'M35'),
  ('MLSGP', 'MLSGP Five', 'M35'),
  ('US Alfortville Rugby', 'Lion''s Five 2', 'M35'),
  ('RC Versailles', '5 du Lys', 'MIXTE'),
  ('RCMASM', 'SwhoBees', 'MIXTE'),
  ('RCP XV', 'Les Tuches', 'MIXTE'),
  ('RC Vincennes', 'Intouch''ables', 'MIXTE'),
  ('ASF Rugby Fontenay-aux-Roses', 'Five N''Roses', 'MIXTE'),
  ('RCMASM', 'Hornet''5', 'MIXTE'),
  ('COM Bagneux', 'Tontons Brasseurs', 'MIXTE'),
  ('RCIA', 'Les Grands Ducs', 'MIXTE'),
  ('PUC', 'PUC de Luxe', 'MIXTE'),
  ('ACBB Boulogne-Billancourt', 'Super 5', 'MIXTE'),
  ('PORC', 'Five Cochères', 'MIXTE'),
  ('Puteaux', 'Cougarachas', 'MIXTE'),
  ('RO Pantin', 'La Pelloche', 'MIXTE'),
  ('RCVMS', 'Les Cherry''s', 'MIXTE'),
  ('MLSGP', 'MLSGP Five', 'MIXTE'),
  ('RAC Rugby', 'VRAC', 'MIXTE'),
  ('Antony Métro 92', 'AMazones 92', 'OPEN_F'),
  ('PORC', 'Five Cochères', 'OPEN_F'),
  ('RCE', 'Padawans', 'OPEN_F'),
  ('RCSO', 'Comètes', 'OPEN_F'),
  ('Antony Métro 92', 'AMazones Family', 'OPEN_F'),
  ('AAS Fresnes Rugby', 'Red-Blue', 'OPEN_F'),
  ('RCP XV', 'Les Tuches', 'OPEN_M'),
  ('PORC', 'Five Cochères', 'OPEN_M'),
  ('Racing 92', 'Racing', 'OPEN_M'),
  ('Antony Métro 92', 'Funky Five Bears', 'OPEN_M'),
  ('RAC Rugby', 'VRAC', 'OPEN_M'),
  ('ACBB Boulogne-Billancourt', 'Super 5', 'OPEN_M'),
  ('ASPTT', 'Les Facteurs', 'OPEN_M'),
  ('RCP XV', 'Les Tuches 2', 'OPEN_M'),
  ('Puteaux', 'Cougarachas', 'OPEN_M'),
  ('US Alfortville Rugby', 'Lion''s Five', 'OPEN_M')
) as v(club, team, category)
join public.clubs c on pg_temp.norm(c.name) = pg_temp.norm(v.club)
where (select count(*) from public.profiles) > 0
on conflict do nothing;

insert into public.regional_rankings (season_id, category, team_id, rank, points, tries_diff, tries, participations, through_round)
select s.id, v.category, t.id, v.rank, v.points, v.tries_diff, v.tries, v.participations, 3
from (values
  ('RCP XV', 'Les Tuches', 'P35', 1, 12, 38, 45, 2),
  ('Puteaux', 'Cougarachas', 'P35', 2, 9, 15, 33, 2),
  ('RCVMS', 'Cherry''s', 'P35', 3, 5, 18, 24, 1),
  ('CSM Gennevillois', 'Jurassik Pack', 'P35', 4, 5, -8, 25, 2),
  ('MLSGP', 'MLSGP Five', 'P35', 5, 4, -4, 12, 1),
  ('ACBB Boulogne-Billancourt', 'Super 5', 'P35', 6, 3, 6, 15, 1),
  ('RAC Rugby', 'VRAC', 'P35', 7, 1, -11, 11, 1),
  ('Saint Cyr Olympique Rugby', 'Casoars', 'P35', 8, 1, -23, 7, 1),
  ('CSM Gennevillois', 'Jurassik Pack 2', 'P35', 9, 1, -31, 3, 1),
  ('Clamart Rugby 92', 'Cla''Marre de Toi', 'M35', 1, 12, 9, 54, 3),
  ('URC78', 'Phoenix', 'M35', 2, 10, 25, 55, 3),
  ('COM Bagneux', 'Tontons Brasseurs', 'M35', 3, 8, 11, 26, 2),
  ('US Alfortville Rugby', 'Lion''s Five', 'M35', 4, 8, -10, 36, 3),
  ('RC Versailles', '5 du Lys', 'M35', 5, 7, -13, 34, 3),
  ('Puteaux', 'Cougarachas', 'M35', 6, 6, 17, 21, 1),
  ('URC78', 'Phoenix 2', 'M35', 7, 6, 9, 30, 2),
  ('RCS Bretigny', 'Bretouch', 'M35', 8, 5, -2, 26, 2),
  ('Racing Nanterre Rugby', 'Bachi Bouzouk', 'M35', 9, 4, -9, 35, 3),
  ('Clamart Rugby 92', 'Cla''Marre de Toi 2', 'M35', 10, 2, 0, 10, 1),
  ('RCSO', 'Les Satellites', 'M35', 11, 2, -33, 15, 2),
  ('MLSGP', 'MLSGP Five', 'M35', 12, 1, -1, 14, 1),
  ('US Alfortville Rugby', 'Lion''s Five 2', 'M35', 13, 1, -19, 7, 1),
  ('RC Versailles', '5 du Lys', 'MIXTE', 1, 18, 71, 85, 3),
  ('RCMASM', 'SwhoBees', 'MIXTE', 2, 15, 63, 87, 3),
  ('RCP XV', 'Les Tuches', 'MIXTE', 3, 14, 44, 67, 3),
  ('RC Vincennes', 'Intouch''ables', 'MIXTE', 4, 7, 4, 31, 2),
  ('ASF Rugby Fontenay-aux-Roses', 'Five N''Roses', 'MIXTE', 5, 6, -10, 52, 3),
  ('RCMASM', 'Hornet''5', 'MIXTE', 6, 5, 26, 29, 1),
  ('COM Bagneux', 'Tontons Brasseurs', 'MIXTE', 7, 4, 3, 22, 1),
  ('RCIA', 'Les Grands Ducs', 'MIXTE', 8, 3, -3, 35, 2),
  ('PUC', 'PUC de Luxe', 'MIXTE', 9, 3, -8, 11, 1),
  ('ACBB Boulogne-Billancourt', 'Super 5', 'MIXTE', 10, 3, -9, 13, 1),
  ('PORC', 'Five Cochères', 'MIXTE', 11, 3, -34, 16, 2),
  ('Puteaux', 'Cougarachas', 'MIXTE', 12, 2, 2, 21, 1),
  ('RO Pantin', 'La Pelloche', 'MIXTE', 13, 2, -45, 10, 2),
  ('RCVMS', 'Les Cherry''s', 'MIXTE', 14, 1, -32, 2, 1),
  ('MLSGP', 'MLSGP Five', 'MIXTE', 15, 1, -34, 5, 1),
  ('RAC Rugby', 'VRAC', 'MIXTE', 16, 1, -37, 7, 1),
  ('Antony Métro 92', 'AMazones 92', 'OPEN_F', 1, 12, 58, 60, 2),
  ('PORC', 'Five Cochères', 'OPEN_F', 2, 9, -7, 18, 2),
  ('RCE', 'Padawans', 'OPEN_F', 3, 8, -8, 19, 2),
  ('RCSO', 'Comètes', 'OPEN_F', 4, 6, -16, 15, 2),
  ('Antony Métro 92', 'AMazones Family', 'OPEN_F', 5, 3, 1, 12, 1),
  ('AAS Fresnes Rugby', 'Red-Blue', 'OPEN_F', 6, 1, -28, 2, 1),
  ('RCP XV', 'Les Tuches', 'OPEN_M', 1, 18, 60, 62, 3),
  ('PORC', 'Five Cochères', 'OPEN_M', 2, 8, -4, 41, 3),
  ('Racing 92', 'Racing', 'OPEN_M', 3, 8, -19, 24, 2),
  ('Antony Métro 92', 'Funky Five Bears', 'OPEN_M', 4, 6, -15, 22, 2),
  ('RAC Rugby', 'VRAC', 'OPEN_M', 5, 5, 4, 19, 1),
  ('ACBB Boulogne-Billancourt', 'Super 5', 'OPEN_M', 6, 5, -1, 11, 1),
  ('ASPTT', 'Les Facteurs', 'OPEN_M', 7, 4, 0, 15, 1),
  ('RCP XV', 'Les Tuches 2', 'OPEN_M', 8, 2, 0, 1, 1),
  ('Puteaux', 'Cougarachas', 'OPEN_M', 9, 1, 3, 15, 1),
  ('US Alfortville Rugby', 'Lion''s Five', 'OPEN_M', 10, 1, -17, 4, 1)
) as v(club, team, category, rank, points, tries_diff, tries, participations)
join public.seasons s on s.label = '2026/2027'
join public.clubs c on pg_temp.norm(c.name) = pg_temp.norm(v.club)
join public.teams t on t.club_id = c.id and t.category = v.category and pg_temp.norm(t.name) = pg_temp.norm(v.team)
on conflict (season_id, category, team_id) do update
  set rank = excluded.rank, points = excluded.points, tries_diff = excluded.tries_diff,
      tries = excluded.tries, participations = excluded.participations, through_round = excluded.through_round,
      computed_at = now();

-- Ces totaux sont aussi les totaux de départ du calcul automatique (open joués ensuite avec l'application).
insert into public.regional_base (season_id, category, team_id, points, tries_diff, tries, participations, through_round)
select season_id, category, team_id, points, tries_diff, tries, participations, through_round
from public.regional_rankings
where through_round = 3
on conflict (season_id, category, team_id) do update
  set points = excluded.points, tries_diff = excluded.tries_diff, tries = excluded.tries,
      participations = excluded.participations, through_round = excluded.through_round;

commit;
