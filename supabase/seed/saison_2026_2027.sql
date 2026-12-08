-- Saison 2026/2027 : calendrier et attribution des plateaux (tableau LIFR du 17/11/2026).
-- À lancer une fois dans le SQL Editor de Supabase, après la migration.
--
-- À vérifier après coup :
--  * Les codes club sont PROVISOIRES (préfixe PROV-) : l'administrateur les remplace par les vrais codes
--    (table clubs). Les responsables d'équipe créent leurs équipes avec ce code.
--  * Format et nombre d'équipes sont des valeurs par défaut (open : 8 équipes, féria : 12) ; ils sont
--    ajustés à la composition du tournoi, selon les inscrits.
--  * Les jours « A préciser » sont posés au dimanche matin, à corriger.
--  * Les plateaux de secours sont en commentaire en fin de fichier (pas de table pour eux).
--  * Les inscriptions ne sont pas ouvertes (aucune période) : à régler tournoi par tournoi.

begin;

insert into public.seasons (label, starts_on, ends_on, hosting_offers_close_on)
values ('2026/2027', '2026-09-01', '2027-06-30', '2026-09-30')
on conflict (label) do nothing;

insert into public.season_dates (season_id, kind, round_number, weekend_start)
select s.id, v.kind, v.round_number, v.weekend_start::date
from public.seasons s,
(values
  ('feria', 1, '2026-09-19'),
  ('open', 1, '2026-09-26'),
  ('feria', 2, '2026-10-03'),
  ('open', 2, '2026-10-10'),
  ('open', 3, '2026-11-07'),
  ('open', 4, '2026-11-21'),
  ('feria', 3, '2026-12-05'),
  ('open', 5, '2026-12-12'),
  ('open', 6, '2027-01-09'),
  ('feria', 4, '2027-01-16'),
  ('open', 7, '2027-01-23'),
  ('open', 8, '2027-02-27'),
  ('feria', 5, '2027-03-13'),
  ('open', 9, '2027-03-20'),
  ('open', 10, '2027-04-24'),
  ('feria', 6, '2027-05-15'),
  ('final', 1, '2027-05-22')
) as v(kind, round_number, weekend_start)
where s.label = '2026/2027'
on conflict (season_id, kind, round_number) do nothing;

-- Clubs organisateurs (code provisoire à remplacer)
insert into public.clubs (code, name) values
  ('PROV-AAS-FRESNES-RUGBY', 'AAS Fresnes Rugby'),
  ('PROV-ACBB-BOULOGNE-BILLANCOURT', 'ACBB Boulogne-Billancourt'),
  ('PROV-ANTONY-METRO-92', 'Antony Métro 92'),
  ('PROV-AS-LAGNY-RUGBY', 'AS Lagny Rugby'),
  ('PROV-ASF-RUGBY-FONTENAY-AUX-ROSES', 'ASF Rugby Fontenay-aux-Roses'),
  ('PROV-ASPTT', 'ASPTT'),
  ('PROV-CLAMART-RUGBY-92', 'Clamart Rugby 92'),
  ('PROV-COM-BAGNEUX', 'COM Bagneux'),
  ('PROV-COURBEVOIE', 'Courbevoie'),
  ('PROV-CSM-GENNEVILLOIS', 'CSM Gennevillois'),
  ('PROV-DOMONT', 'Domont'),
  ('PROV-PORC', 'PORC'),
  ('PROV-PUC', 'PUC'),
  ('PROV-PUTEAUX', 'Puteaux'),
  ('PROV-RAC-RUGBY', 'RAC Rugby'),
  ('PROV-RACING-92', 'Racing 92'),
  ('PROV-RACING-NANTERRE-RUGBY', 'Racing Nanterre Rugby'),
  ('PROV-RC-VERSAILLES', 'RC Versailles'),
  ('PROV-RC-VINCENNES', 'RC Vincennes'),
  ('PROV-RCC78', 'RCC78'),
  ('PROV-RCE', 'RCE'),
  ('PROV-RCIA', 'RCIA'),
  ('PROV-RCMASM', 'RCMASM'),
  ('PROV-RCP-XV', 'RCP XV'),
  ('PROV-RCS-BRETIGNY', 'RCS Bretigny'),
  ('PROV-RCSO', 'RCSO'),
  ('PROV-RCVMS', 'RCVMS'),
  ('PROV-RO-YERROIS', 'RO Yerrois'),
  ('PROV-RS-77-FONTAINEBLEAU', 'RS 77 Fontainebleau'),
  ('PROV-RUGBY-CLUB-ACHERES', 'Rugby Club Acheres'),
  ('PROV-SAINT-CYR-OLYMPIQUE-RUGBY', 'Saint Cyr Olympique Rugby'),
  ('PROV-STADE-FRANCAIS', 'Stade Français'),
  ('PROV-SURESNES', 'Suresnes'),
  ('PROV-URC78', 'URC78'),
  ('PROV-US-ALFORTVILLE-RUGBY', 'US Alfortville Rugby')
on conflict (code) do nothing;

-- Tournois attribués (plateau principal)
insert into public.tournaments (season_date_id, category, name, date, half_day, format_key, host_club_id, max_teams)
select d.id, v.category, v.name, v.day::date, v.half, v.format_key, c.id, v.max_teams
from (values
  ('feria', 1, null, 'F1 Féria', '2026-09-20', 'morning', 'feria-12', 12, 'PROV-AS-LAGNY-RUGBY'),
  ('open', 1, 'MIXTE', 'D1 Mixte', '2026-09-27', 'morning', 'open-8-1t', 8, 'PROV-RC-VERSAILLES'),
  ('open', 1, 'OPEN_M', 'D1 Open masculin', '2026-09-27', 'morning', 'open-8-1t', 8, 'PROV-RCP-XV'),
  ('open', 1, 'M35', 'D1 Mixte +35', '2026-09-27', 'morning', 'open-8-1t', 8, 'PROV-URC78'),
  ('feria', 2, null, 'F2 Féria', '2026-10-04', 'morning', 'feria-12', 12, 'PROV-US-ALFORTVILLE-RUGBY'),
  ('open', 2, 'MIXTE', 'D2 Mixte', '2026-10-11', 'morning', 'open-8-1t', 8, 'PROV-RCMASM'),
  ('open', 2, 'OPEN_F', 'D2 Open féminin', '2026-10-11', 'morning', 'open-8-1t', 8, 'PROV-RCE'),
  ('open', 2, 'OPEN_M', 'D2 Open masculin', '2026-10-10', 'morning', 'open-8-1t', 8, 'PROV-PORC'),
  ('open', 2, 'P35', 'D2 Masculin +35', '2026-10-11', 'morning', 'open-8-1t', 8, 'PROV-RCP-XV'),
  ('open', 2, 'M35', 'D2 Mixte +35', '2026-10-11', 'morning', 'open-8-1t', 8, 'PROV-CLAMART-RUGBY-92'),
  ('open', 3, 'MIXTE', 'D3 Mixte', '2026-11-08', 'morning', 'open-8-1t', 8, 'PROV-ACBB-BOULOGNE-BILLANCOURT'),
  ('open', 3, 'OPEN_F', 'D3 Open féminin', '2026-11-08', 'morning', 'open-8-1t', 8, 'PROV-ANTONY-METRO-92'),
  ('open', 3, 'OPEN_M', 'D3 Open masculin', '2026-11-08', 'morning', 'open-8-1t', 8, 'PROV-RAC-RUGBY'), -- jour à préciser
  ('open', 3, 'P35', 'D3 Masculin +35', '2026-11-08', 'morning', 'open-8-1t', 8, 'PROV-CSM-GENNEVILLOIS'),
  ('open', 3, 'M35', 'D3 Mixte +35', '2026-11-08', 'morning', 'open-8-1t', 8, 'PROV-RCSO'),
  ('open', 4, 'MIXTE', 'D4 Mixte', '2026-11-22', 'morning', 'open-8-1t', 8, 'PROV-RUGBY-CLUB-ACHERES'),
  ('open', 4, 'OPEN_F', 'D4 Open féminin', '2026-11-22', 'afternoon', 'open-8-1t', 8, 'PROV-PORC'),
  ('open', 4, 'OPEN_M', 'D4 Open masculin', '2026-11-22', 'morning', 'open-8-1t', 8, 'PROV-RACING-92'),
  ('open', 4, 'P35', 'D4 Masculin +35', '2026-11-22', 'morning', 'open-8-1t', 8, 'PROV-SAINT-CYR-OLYMPIQUE-RUGBY'),
  ('open', 4, 'M35', 'D4 Mixte +35', '2026-11-22', 'morning', 'open-8-1t', 8, 'PROV-RCS-BRETIGNY'),
  ('open', 4, 'M50', 'D4 Mixte +50', '2026-11-21', 'afternoon', 'open-8-1t', 8, 'PROV-RAC-RUGBY'),
  ('feria', 3, null, 'F3 Féria', '2026-12-06', 'morning', 'feria-12', 12, 'PROV-ANTONY-METRO-92'),
  ('open', 5, 'MIXTE', 'D5 Mixte', '2026-12-12', 'morning', 'open-8-1t', 8, 'PROV-RC-VERSAILLES'),
  ('open', 5, 'OPEN_F', 'D5 Open féminin', '2026-12-13', 'morning', 'open-8-1t', 8, 'PROV-RUGBY-CLUB-ACHERES'),
  ('open', 5, 'OPEN_M', 'D5 Open masculin', '2026-12-13', 'morning', 'open-8-1t', 8, 'PROV-AS-LAGNY-RUGBY'),
  ('open', 5, 'P35', 'D5 Masculin +35', '2026-12-13', 'morning', 'open-8-1t', 8, 'PROV-DOMONT'),
  ('open', 5, 'M35', 'D5 Mixte +35', '2026-12-13', 'morning', 'open-8-1t', 8, 'PROV-RACING-NANTERRE-RUGBY'),
  ('open', 5, 'M50', 'D5 Mixte +50', '2026-12-13', 'afternoon', 'open-8-1t', 8, 'PROV-PUTEAUX'),
  ('open', 6, 'MIXTE', 'D6 Mixte', '2027-01-10', 'morning', 'open-8-1t', 8, 'PROV-PUTEAUX'), -- jour à préciser
  ('open', 6, 'OPEN_F', 'D6 Open féminin', '2027-01-10', 'morning', 'open-8-1t', 8, 'PROV-RCIA'),
  ('open', 6, 'OPEN_M', 'D6 Open masculin', '2027-01-10', 'morning', 'open-8-1t', 8, 'PROV-COURBEVOIE'),
  ('open', 6, 'P35', 'D6 Masculin +35', '2027-01-10', 'morning', 'open-8-1t', 8, 'PROV-ACBB-BOULOGNE-BILLANCOURT'),
  ('open', 6, 'M35', 'D6 Mixte +35', '2027-01-10', 'morning', 'open-8-1t', 8, 'PROV-US-ALFORTVILLE-RUGBY'),
  ('open', 6, 'M50', 'D6 Mixte +50', '2027-01-10', 'morning', 'open-8-1t', 8, 'PROV-COM-BAGNEUX'), -- jour à préciser
  ('feria', 4, null, 'F4 Féria', '2027-01-16', 'morning', 'feria-12', 12, 'PROV-PORC'),
  ('open', 7, 'MIXTE', 'D7 Mixte', '2027-01-23', 'morning', 'open-8-1t', 8, 'PROV-PORC'),
  ('open', 7, 'OPEN_F', 'D7 Open féminin', '2027-01-23', 'morning', 'open-8-1t', 8, 'PROV-RCSO'),
  ('open', 7, 'OPEN_M', 'D7 Open masculin', '2027-01-24', 'morning', 'open-8-1t', 8, 'PROV-ANTONY-METRO-92'),
  ('open', 7, 'P35', 'D7 Masculin +35', '2027-01-24', 'morning', 'open-8-1t', 8, 'PROV-CLAMART-RUGBY-92'),
  ('open', 7, 'M35', 'D7 Mixte +35', '2027-01-24', 'morning', 'open-8-1t', 8, 'PROV-RCS-BRETIGNY'),
  ('open', 7, 'M50', 'D7 Mixte +50', '2027-01-24', 'afternoon', 'open-8-1t', 8, 'PROV-ASPTT'),
  ('open', 8, 'MIXTE', 'D8 Mixte', '2027-02-27', 'morning', 'open-8-1t', 8, 'PROV-RCIA'),
  ('open', 8, 'OPEN_F', 'D8 Open féminin', '2027-02-28', 'morning', 'open-8-1t', 8, 'PROV-PORC'),
  ('open', 8, 'OPEN_M', 'D8 Open masculin', '2027-02-28', 'morning', 'open-8-1t', 8, 'PROV-SURESNES'), -- jour à préciser
  ('open', 8, 'P35', 'D8 Masculin +35', '2027-02-28', 'morning', 'open-8-1t', 8, 'PROV-PUTEAUX'),
  ('open', 8, 'M35', 'D8 Mixte +35', '2027-02-28', 'morning', 'open-8-1t', 8, 'PROV-RACING-NANTERRE-RUGBY'),
  ('open', 8, 'M50', 'D8 Mixte +50', '2027-02-28', 'morning', 'open-8-1t', 8, 'PROV-ANTONY-METRO-92'),
  ('feria', 5, null, 'F5 Féria', '2027-03-14', 'morning', 'feria-12', 12, 'PROV-RO-YERROIS'),
  ('open', 9, 'MIXTE', 'D9 Mixte', '2027-03-21', 'morning', 'open-8-1t', 8, 'PROV-ASF-RUGBY-FONTENAY-AUX-ROSES'),
  ('open', 9, 'OPEN_F', 'D9 Open féminin', '2027-03-21', 'morning', 'open-8-1t', 8, 'PROV-RCE'),
  ('open', 9, 'OPEN_M', 'D9 Open masculin', '2027-03-21', 'morning', 'open-8-1t', 8, 'PROV-AAS-FRESNES-RUGBY'),
  ('open', 9, 'P35', 'D9 Masculin +35', '2027-03-21', 'morning', 'open-8-1t', 8, 'PROV-RCVMS'),
  ('open', 9, 'M35', 'D9 Mixte +35', '2027-03-21', 'morning', 'open-8-1t', 8, 'PROV-US-ALFORTVILLE-RUGBY'),
  ('open', 9, 'M50', 'D9 Mixte +50', '2027-03-21', 'morning', 'open-8-1t', 8, 'PROV-COM-BAGNEUX'), -- jour à préciser
  ('open', 10, 'MIXTE', 'D10 Mixte', '2027-04-25', 'morning', 'open-8-1t', 8, 'PROV-PUC'), -- jour à préciser
  ('open', 10, 'OPEN_F', 'D10 Open féminin', '2027-04-25', 'morning', 'open-8-1t', 8, 'PROV-ANTONY-METRO-92'),
  ('open', 10, 'OPEN_M', 'D10 Open masculin', '2027-04-25', 'morning', 'open-8-1t', 8, 'PROV-STADE-FRANCAIS'),
  ('open', 10, 'P35', 'D10 Masculin +35', '2027-04-25', 'morning', 'open-8-1t', 8, 'PROV-RCC78'),
  ('open', 10, 'M35', 'D10 Mixte +35', '2027-04-25', 'morning', 'open-8-1t', 8, 'PROV-RC-VERSAILLES'),
  ('open', 10, 'M50', 'D10 Mixte +50', '2027-04-25', 'morning', 'open-8-1t', 8, 'PROV-PUTEAUX'),
  ('feria', 6, null, 'F6 Féria', '2027-05-16', 'morning', 'feria-12', 12, 'PROV-RUGBY-CLUB-ACHERES')
) as v(kind, round_number, category, name, day, half, format_key, max_teams, club_code)
join public.seasons s on s.label = '2026/2027'
join public.season_dates d on d.season_id = s.id and d.kind = v.kind and d.round_number = v.round_number
join public.clubs c on c.code = v.club_code
where not exists (
  select 1 from public.tournaments t
  where t.season_date_id = d.id and t.category is not distinct from v.category
);

commit;

-- Plateaux de secours (non enregistrés) :
--  D3 Mixte : RC Vincennes - Les Intouch'ables (Dimanche 8 novembre matin)
--  D4 Mixte : RS 77 Fontainebleau (Samedi 21 novembre matin)
--  D6 Mixte : ASPTT (A préciser)
--  D7 Mixte : ASF RUGBY FONTENAY-AUX-ROSES - Fives&Roses (dimanche 24 janvier matin)
--  D8 Mixte : ACBB Boulogne-Billancourt - Super 5 (dimanche 28 février matin)
--  D9 Mixte : PUC - Le Puc de Luxe (A préciser)
--  D10 Mixte : Puteaux - Cougarachas (A préciser)
