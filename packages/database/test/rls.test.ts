import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';

const MIGRATIONS = join(import.meta.dirname, '../../../supabase/migrations');

/** Reproduit le minimum de Supabase Auth : rôles, table des utilisateurs, auth.uid(). */
const SUPABASE_STUB = `
  create role anon nologin;
  create role authenticated nologin;
  create schema auth;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb, last_sign_in_at timestamptz);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
`;

const ADMIN = '00000000-0000-0000-0000-000000000001';
const ORGA = '00000000-0000-0000-0000-000000000002';
const SCORER = '00000000-0000-0000-0000-000000000003';
const MANAGER = '00000000-0000-0000-0000-000000000004';
const OTHER = '00000000-0000-0000-0000-000000000005';

let db: PGlite;
let tournamentId: string;
let publicTournamentId: string;
let clubId: string;
let seasonId: string;
let openDateId: string; // D3 : week-end du 12-13 décembre 2026
let feriaDateId: string; // F2
let teamId: string;

/** Exécute une requête avec l'identité d'un utilisateur (null = visiteur anonyme). */
async function as<T>(user: string | null, sql: string, params: unknown[] = []): Promise<T[]> {
  await db.exec(`set role ${user ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${user ?? ''}', false);`);
  try {
    return (await db.query<T>(sql, params)).rows;
  } finally {
    await db.exec('reset role');
  }
}

const rejected = async (user: string | null, sql: string, params: unknown[] = []) => {
  await expect(as(user, sql, params)).rejects.toThrow();
};

beforeEach(async () => {
  db = new PGlite();
  await db.exec(SUPABASE_STUB);
  for (const f of readdirSync(MIGRATIONS).sort()) await db.exec(readFileSync(join(MIGRATIONS, f), 'utf8'));

  for (const id of [ADMIN, ORGA, SCORER, MANAGER, OTHER]) await db.query('insert into auth.users (id) values ($1)', [id]);
  clubId = (await db.query<{ id: string }>("insert into public.clubs (code, name) values ('C123', 'PUC') returning id")).rows[0]!.id;
  seasonId = (
    await db.query<{ id: string }>(
      "insert into public.seasons (label, starts_on, ends_on, hosting_offers_close_on) values ('2026/2027', '2026-09-01', '2027-06-30', current_date + 30) returning id",
    )
  ).rows[0]!.id;
  openDateId = (
    await db.query<{ id: string }>("insert into public.season_dates (season_id, kind, round_number, weekend_start) values ($1, 'open', 3, '2026-12-12') returning id", [seasonId])
  ).rows[0]!.id;
  feriaDateId = (
    await db.query<{ id: string }>("insert into public.season_dates (season_id, kind, round_number, weekend_start) values ($1, 'feria', 2, '2026-12-12') returning id", [seasonId])
  ).rows[0]!.id;
  tournamentId = (
    await db.query<{ id: string }>(
      `insert into public.tournaments (season_date_id, category, name, date, half_day, format_key, max_teams, registration_opens_at, registration_closes_at)
       values ($1, 'OPEN_M', 'Privé', '2026-12-13', 'morning', 'open-8-1t', 8, now() - interval '1 day', now() + interval '1 day') returning id`,
      [openDateId],
    )
  ).rows[0]!.id;
  publicTournamentId = (
    await db.query<{ id: string }>(
      "insert into public.tournaments (season_date_id, category, name, date, half_day, format_key, max_teams, published) values ($1, 'MIXTE', 'Public', '2026-12-13', 'afternoon', 'open-4', 4, true) returning id",
      [openDateId],
    )
  ).rows[0]!.id;
  await db.query("insert into public.user_roles (user_id, role) values ($1, 'admin')", [ADMIN]);
  await db.query("insert into public.user_roles (user_id, role, tournament_id) values ($1, 'organizer', $2), ($3, 'scorer', $2)", [ORGA, tournamentId, SCORER]);
  teamId = (
    await db.query<{ id: string }>("insert into public.teams (club_id, name, category, manager_id) values ($1, 'Les Fous', 'OPEN_M', $2) returning id", [clubId, MANAGER])
  ).rows[0]!.id;
});

describe('visiteur anonyme', () => {
  it('voit les tournois publiés et leur journal, pas les autres', async () => {
    await db.query("insert into public.tournament_events (id, tournament_id, event, at) values (gen_random_uuid(), $1, '{}', now()), (gen_random_uuid(), $2, '{}', now())", [publicTournamentId, tournamentId]);
    expect((await as<{ name: string }>(null, 'select name from public.tournaments')).map((t) => t.name)).toEqual(['Public']);
    expect(await as(null, 'select * from public.tournament_events')).toHaveLength(1);
    expect(await as(null, 'select * from public.clubs')).toHaveLength(1);
  });

  it('ne voit ni les équipes, ni les inscriptions, ni les rôles', async () => {
    await rejected(null, 'select * from public.teams');
    await rejected(null, 'select * from public.registrations');
    await rejected(null, 'select * from public.user_roles');
  });

  it('ne peut rien écrire', async () => {
    await rejected(null, "insert into public.clubs (code, name) values ('X', 'X')");
    await rejected(null, "insert into public.tournament_events (id, tournament_id, event, at) values (gen_random_uuid(), $1, '{}', now())", [publicTournamentId]);
  });
});

describe('responsable d\'équipe', () => {
  it('crée son équipe', async () => {
    await as(OTHER, "insert into public.teams (club_id, name, category) values ($1, 'Autres', 'P35')", [clubId]);
  });

  it('ne voit que ses équipes', async () => {
    expect(await as(MANAGER, 'select * from public.teams')).toHaveLength(1);
    expect(await as(OTHER, 'select * from public.teams')).toHaveLength(0);
  });

  it('ne peut pas changer le club ni le responsable', async () => {
    await as(MANAGER, "update public.teams set name = 'Renommée' where id = $1", [teamId]);
    await rejected(MANAGER, 'update public.teams set manager_id = $2 where id = $1', [teamId, OTHER]);
  });

  it('inscrit son équipe pendant la période ouverte ; l\'heure vient du serveur', async () => {
    const rows = await as<{ registered_at: string }>(
      MANAGER,
      "insert into public.registrations (tournament_id, team_id, registered_at) values ($1, $2, '2000-01-01') returning registered_at",
      [tournamentId, teamId],
    );
    expect(new Date(rows[0]!.registered_at).getFullYear()).toBeGreaterThan(2020);
  });

  it('annule son inscription tant que les inscriptions sont ouvertes, plus après la clôture', async () => {
    await as(MANAGER, 'insert into public.registrations (tournament_id, team_id) values ($1, $2)', [tournamentId, teamId]);
    expect(await as(OTHER, 'delete from public.registrations where tournament_id = $1 returning id', [tournamentId])).toHaveLength(0);
    await as(ADMIN, "update public.tournaments set registration_closes_at = now() - interval '1 minute' where id = $1", [tournamentId]);
    expect(await as(MANAGER, 'delete from public.registrations where tournament_id = $1 returning id', [tournamentId])).toHaveLength(0);
    await as(ADMIN, "update public.tournaments set registration_closes_at = now() + interval '1 day' where id = $1", [tournamentId]);
    expect(await as(MANAGER, 'delete from public.registrations where tournament_id = $1 returning id', [tournamentId])).toHaveLength(1);
  });

  it('ne peut pas inscrire l\'équipe d\'un autre', async () => {
    await rejected(OTHER, 'insert into public.registrations (tournament_id, team_id) values ($1, $2)', [tournamentId, teamId]);
  });

  it('ne peut pas s\'inscrire une fois les inscriptions closes', async () => {
    await db.query("update public.tournaments set registration_closes_at = now() - interval '1 minute' where id = $1", [tournamentId]);
    await rejected(MANAGER, 'insert into public.registrations (tournament_id, team_id) values ($1, $2)', [tournamentId, teamId]);
  });

  it('ne peut pas s\'inscrire avant l\'ouverture ni sans horaire de clôture', async () => {
    await db.query("update public.tournaments set registration_opens_at = now() + interval '1 hour', registration_closes_at = now() + interval '2 hours' where id = $1", [tournamentId]);
    await rejected(MANAGER, 'insert into public.registrations (tournament_id, team_id) values ($1, $2)', [tournamentId, teamId]);
    await rejected(MANAGER, 'insert into public.registrations (tournament_id, team_id) values ($1, $2)', [publicTournamentId, teamId]);
  });

  it('ne peut pas changer le statut de son inscription', async () => {
    await as(MANAGER, 'insert into public.registrations (tournament_id, team_id) values ($1, $2)', [tournamentId, teamId]);
    expect(await as(MANAGER, "update public.registrations set status = 'accepted' returning id")).toHaveLength(0);
  });
});

describe('organisateur et table de marque', () => {
  beforeEach(async () => {
    await as(MANAGER, 'insert into public.registrations (tournament_id, team_id) values ($1, $2)', [tournamentId, teamId]);
  });

  it('l\'organisateur voit les inscriptions et les équipes inscrites, sans changer le statut ; l\'administrateur le change ; l\'heure reste figée', async () => {
    expect(await as(ORGA, 'select * from public.registrations')).toHaveLength(1);
    expect(await as(ORGA, 'select * from public.teams')).toHaveLength(1);
    await rejected(ORGA, "update public.registrations set status = 'accepted'");
    expect(await as(ADMIN, "update public.registrations set status = 'accepted' returning id")).toHaveLength(1);
    await rejected(ORGA, "update public.registrations set registered_at = '2000-01-01'");
  });

  it('la table de marque ne voit pas les inscriptions', async () => {
    expect(await as(SCORER, 'select * from public.registrations')).toHaveLength(0);
    expect(await as(SCORER, 'select * from public.teams')).toHaveLength(1);
  });

  it('la table de marque et l\'organisateur ajoutent des événements, pas le responsable', async () => {
    const insert = "insert into public.tournament_events (id, tournament_id, event, at) values (gen_random_uuid(), $1, '{\"type\":\"score_entered\"}', now())";
    await as(SCORER, insert, [tournamentId]);
    await as(ORGA, insert, [tournamentId]);
    await rejected(MANAGER, insert, [tournamentId]);
    await rejected(SCORER, insert, [publicTournamentId]);
  });

  it('le journal est en ajout seul : ni modification ni suppression', async () => {
    await as(SCORER, "insert into public.tournament_events (id, tournament_id, event, at) values ('11111111-1111-1111-1111-111111111111', $1, '{}', now())", [tournamentId]);
    await rejected(SCORER, "update public.tournament_events set event = '{\"x\":1}'");
    await rejected(SCORER, 'delete from public.tournament_events');
    await rejected(ADMIN, 'delete from public.tournament_events');
  });

  it('un événement renvoyé deux fois ne crée pas de doublon', async () => {
    const insert = "insert into public.tournament_events (id, tournament_id, event, at) values ('22222222-2222-2222-2222-222222222222', $1, '{}', now()) on conflict (id) do nothing";
    await as(SCORER, insert, [tournamentId]);
    await as(SCORER, insert, [tournamentId]);
    expect(await as(SCORER, 'select * from public.tournament_events')).toHaveLength(1);
  });

  it('l\'organisateur modifie son tournoi, pas celui des autres', async () => {
    expect(await as(ORGA, "update public.tournaments set venue = 'Stade' where id = $1 returning id", [tournamentId])).toHaveLength(1);
    expect(await as(ORGA, "update public.tournaments set name = 'x' where id = $1 returning id", [publicTournamentId])).toHaveLength(0);
    await rejected(ORGA, "insert into public.tournaments (season_date_id, category, name, date, half_day, format_key, max_teams) values ($1, 'OPEN_M', 'x', '2026-12-13', 'morning', 'open-4', 4)", [openDateId]);
  });
});

describe('administrateur', () => {
  it('gère clubs, saisons, tournois, rôles et classement régional', async () => {
    await as(ADMIN, "insert into public.clubs (code, name) values ('C999', 'Nouveau')");
    await as(ADMIN, "insert into public.tournaments (season_date_id, name, date, half_day, format_key, max_teams) values ($1, 'Féria', '2026-12-12', 'morning', 'feria-12', 12)", [feriaDateId]);
    await as(ADMIN, "insert into public.regional_rankings (season_id, category, team_id, rank, points) values ($1, 'MIXTE', $2, 3, 12)", [seasonId, teamId]);
    await as(ADMIN, "insert into public.user_roles (user_id, role, tournament_id) values ($1, 'scorer', $2)", [OTHER, tournamentId]);
    expect(await as(ADMIN, 'select * from public.teams')).toHaveLength(1);
  });

  it('un simple utilisateur ne peut pas se donner un rôle ni créer un club', async () => {
    await rejected(OTHER, "insert into public.user_roles (user_id, role) values ($1, 'admin')", [OTHER]);
    await rejected(OTHER, "insert into public.clubs (code, name) values ('Z', 'Z')");
  });

  it('un profil est créé à l\'inscription d\'un utilisateur', async () => {
    expect((await db.query('select * from public.profiles')).rows).toHaveLength(5);
  });
});

describe('équipes et catégories', () => {
  it('un club a plusieurs équipes, une par catégorie, avec des noms différents ; même nom et même catégorie refusés', async () => {
    const t = 'insert into public.teams (club_id, name, category) values ($1, $2, $3)';
    await as(MANAGER, t, [clubId, 'Funky Five Bears', 'OPEN_M']);
    await as(MANAGER, t, [clubId, 'Amazones92', 'OPEN_F']);
    await as(MANAGER, t, [clubId, 'Funky Five Family', 'MIXTE']);
    await as(MANAGER, t, [clubId, 'Funky Five Grizzlies', 'M50']);
    await rejected(MANAGER, t, [clubId, 'funky five bears', 'OPEN_M']);
    await as(MANAGER, t, [clubId, 'Funky Five Bears', 'P35']);
  });

  it('un open n\'accepte que la catégorie du tournoi', async () => {
    // tournoi D3 « Privé » : Open masculin ; une équipe mixte ne peut pas s'y inscrire
    const mixte = (await db.query<{ id: string }>("insert into public.teams (club_id, name, category, manager_id) values ($1, 'Les Mixtes', 'MIXTE', $2) returning id", [clubId, MANAGER])).rows[0]!.id;
    await rejected(MANAGER, 'insert into public.registrations (tournament_id, team_id) values ($1, $2)', [tournamentId, mixte]);
    await as(MANAGER, 'insert into public.registrations (tournament_id, team_id) values ($1, $2)', [tournamentId, teamId]);
  });

  it('féria : la catégorie jouée vient de l\'équipe ; l\'organisateur peut la changer, pas le responsable', async () => {
    const feria = (
      await db.query<{ id: string }>(
        "insert into public.tournaments (season_date_id, name, date, half_day, format_key, max_teams, registration_opens_at, registration_closes_at) values ($1, 'Féria', '2026-12-12', 'morning', 'feria-12', 12, now() - interval '1 day', now() + interval '1 day') returning id",
        [feriaDateId],
      )
    ).rows[0]!.id;
    await db.query("insert into public.user_roles (user_id, role, tournament_id) values ($1, 'organizer', $2)", [ORGA, feria]);
    const rows = await as<{ category: string }>(MANAGER, "insert into public.registrations (tournament_id, team_id, category) values ($1, $2, 'OPEN_F') returning category", [feria, teamId]);
    expect(rows[0]!.category).toBe('OPEN_M');
    expect(await as(MANAGER, "update public.registrations set category = 'P35' where tournament_id = $1 returning id", [feria])).toHaveLength(0);
    expect(await as(ORGA, "update public.registrations set category = 'P35' where tournament_id = $1 returning category", [feria])).toHaveLength(1);
  });
});

describe('saisons, classement régional et candidatures', () => {
  const CLUB_REP = '00000000-0000-0000-0000-000000000006';
  const offer = "insert into public.hosting_offers (season_date_id, club_id, category, preferred_half_day) values ($1, $2, 'MIXTE', 'morning')";

  beforeEach(async () => {
    await db.query('insert into auth.users (id) values ($1)', [CLUB_REP]);
    await db.query('insert into public.club_members (user_id, club_id) values ($1, $2)', [CLUB_REP, clubId]);
  });

  it('saisons et classement régional sont publics, écrits par l\'administrateur seulement', async () => {
    expect(await as(null, 'select * from public.seasons')).toHaveLength(1);
    await as(ADMIN, "insert into public.regional_rankings (season_id, category, team_id, rank, points) values ($1, 'MIXTE', $2, 1, 20)", [seasonId, teamId]);
    expect(await as(null, 'select * from public.regional_rankings')).toHaveLength(1);
    await rejected(MANAGER, "insert into public.regional_rankings (season_id, category, team_id, rank) values ($1, 'MIXTE', $2, 1)", [seasonId, teamId]);
    await rejected(MANAGER, "insert into public.seasons (label, starts_on, ends_on) values ('x', '2027-09-01', '2028-06-30')");
  });

  it('un open a une catégorie, une féria n\'en a pas', async () => {
    await rejected(ADMIN, "insert into public.tournaments (season_date_id, name, date, half_day, format_key, max_teams) values ($1, 'x', '2026-12-12', 'morning', 'open-4', 4)", [openDateId]);
    await rejected(ADMIN, "insert into public.tournaments (season_date_id, category, name, date, half_day, format_key, max_teams) values ($1, 'MIXTE', 'x', '2026-12-12', 'morning', 'feria-12', 12)", [feriaDateId]);
  });

  it('le tournoi a lieu le week-end de sa date, sur une demi-journée ; elle peut changer', async () => {
    const t = "insert into public.tournaments (season_date_id, category, name, date, half_day, format_key, max_teams) values ($1, 'OPEN_F', 'D3', $2, $3, 'open-4', 4)";
    await rejected(ADMIN, t, [openDateId, '2026-12-19', 'morning']);
    await rejected(ADMIN, t, [openDateId, '2026-12-12', 'evening']);
    await as(ADMIN, t, [openDateId, '2026-12-12', 'morning']);
    await as(ADMIN, "update public.tournaments set date = '2026-12-13', half_day = 'afternoon' where name = 'D3'");
    await rejected(ADMIN, "update public.tournaments set date = '2026-12-20' where name = 'D3'");
  });

  it('un numéro de date n\'existe qu\'une fois par saison et par type ; la finale est unique ; le week-end commence un samedi', async () => {
    await rejected(ADMIN, "insert into public.season_dates (season_id, kind, round_number, weekend_start) values ($1, 'open', 3, '2027-01-09')", [seasonId]);
    await rejected(ADMIN, "insert into public.season_dates (season_id, kind, round_number, weekend_start) values ($1, 'open', 4, '2027-01-10')", [seasonId]);
    await rejected(ADMIN, "insert into public.season_dates (season_id, kind, round_number, weekend_start) values ($1, 'final', 2, '2027-06-12')", [seasonId]);
    expect(await as(null, 'select * from public.season_dates')).toHaveLength(2);
    await rejected(MANAGER, "insert into public.season_dates (season_id, kind, round_number, weekend_start) values ($1, 'open', 4, '2027-01-09')", [seasonId]);
  });

  it('finale régionale : un tournoi par catégorie sur le même week-end, au même lieu', async () => {
    const finalId = (await db.query<{ id: string }>("insert into public.season_dates (season_id, kind, round_number, weekend_start) values ($1, 'final', 1, '2027-06-12') returning id", [seasonId])).rows[0]!.id;
    const t = "insert into public.tournaments (season_date_id, category, name, date, half_day, format_key, max_teams, host_club_id) values ($1, $2, 'Finale', '2027-06-12', 'morning', 'open-8-1t', 8, $3)";
    for (const c of ['OPEN_M', 'P35', 'MIXTE', 'M35', 'M50', 'OPEN_F']) await as(ADMIN, t, [finalId, c, clubId]);
    expect(await db.query('select * from public.tournaments where season_date_id = $1', [finalId]).then((r) => r.rows)).toHaveLength(6);
  });

  it('un représentant de club propose d\'accueillir un tournoi avant la date limite', async () => {
    await as(CLUB_REP, offer, [openDateId, clubId]);
    expect(await as(CLUB_REP, 'select * from public.hosting_offers')).toHaveLength(1);
    expect(await as(OTHER, 'select * from public.hosting_offers').catch(() => [])).toHaveLength(0);
  });

  it('pas de candidature après la date limite, pour un autre club, ni sans être représentant', async () => {
    await db.query("update public.seasons set hosting_offers_close_on = current_date - 1");
    await rejected(CLUB_REP, offer, [openDateId, clubId]);
    await db.query("update public.seasons set hosting_offers_close_on = current_date + 5");
    const otherClub = (await db.query<{ id: string }>("insert into public.clubs (code, name) values ('C456', 'Autre') returning id")).rows[0]!.id;
    await rejected(CLUB_REP, offer, [openDateId, otherClub]);
    await rejected(OTHER, offer, [openDateId, clubId]);
  });

  it('le représentant ne peut pas accepter sa propre candidature ; l\'administrateur oui', async () => {
    await as(CLUB_REP, offer, [openDateId, clubId]);
    expect(await as(CLUB_REP, "update public.hosting_offers set status = 'accepted' returning id")).toHaveLength(0);
    expect(await as(ADMIN, "update public.hosting_offers set status = 'accepted' returning id")).toHaveLength(1);
  });
});

describe('résultats des opens et classement régional', () => {
  it('lisibles par tous, écrits seulement par l\'administrateur', async () => {
    const sql = "insert into public.open_results (season_id, category, round_number, team_id, place, tries_diff, tries) values ($1, 'MIXTE', 5, $2, 1, 7, 12)";
    await rejected(MANAGER, sql, [seasonId, teamId]);
    await rejected(null, sql, [seasonId, teamId]);
    await as(ADMIN, sql, [seasonId, teamId]);
    expect(await as(null, 'select place from public.open_results')).toHaveLength(1);
    await rejected(MANAGER, "insert into public.regional_base (season_id, category, team_id, through_round) values ($1, 'MIXTE', $2, 3)", [seasonId, teamId]);
    await as(ADMIN, "insert into public.regional_base (season_id, category, team_id, points, through_round) values ($1, 'MIXTE', $2, 9, 3)", [seasonId, teamId]);
    expect(await as(null, 'select points from public.regional_base')).toHaveLength(1);
  });
});

describe('classement du championnat public', () => {
  it('un visiteur lit le classement avec les noms, sans accéder à la table des équipes', async () => {
    await db.query("insert into public.regional_rankings (season_id, category, team_id, rank, points, tries_diff, tries, participations, through_round) values ($1, 'MIXTE', $2, 1, 18, 71, 85, 3, 3)", [seasonId, teamId]);
    const rows = await as<{ team_name: string; club_name: string; points: string }>(null, 'select team_name, club_name, points from public.regional_standings');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ team_name: 'Les Fous', club_name: 'PUC' });
    await rejected(null, 'select manager_id from public.teams');
  });
});

describe('e-mail dans le profil (rattacher un représentant à un club)', () => {
  it("le profil d'un nouvel utilisateur porte son e-mail, lisible par l'administrateur seulement", async () => {
    const id = '00000000-0000-0000-0000-0000000000aa';
    await db.query("insert into auth.users (id, email) values ($1, 'rep@club.fr')", [id]);
    expect(await as(ADMIN, "select id from public.profiles where lower(email) = 'rep@club.fr'")).toHaveLength(1);
    expect(await as(OTHER, "select id from public.profiles where email = 'rep@club.fr'")).toHaveLength(0);
  });

  it("l'administrateur rattache ce compte à un club, que le représentant peut ensuite proposer", async () => {
    const id = '00000000-0000-0000-0000-0000000000bb';
    await db.query("insert into auth.users (id, email) values ($1, 'rep2@club.fr')", [id]);
    await as(ADMIN, 'insert into public.club_members (user_id, club_id) values ($1, $2)', [id, clubId]);
    expect(await as(id, "insert into public.hosting_offers (season_date_id, club_id, category) values ($1, $2, 'MIXTE') returning id", [openDateId, clubId])).toHaveLength(1);
  });
});

describe('page publique d\'un tournoi : configuration publiée', () => {
  it('un visiteur lit la configuration (setup) d\'un tournoi publié, pas celle d\'un tournoi privé', async () => {
    await db.query("update public.tournaments set setup = '{\"formatKey\":\"open-8-1t\"}'");
    const rows = await as<{ id: string; formatkey: string }>(null, "select id, setup->>'formatKey' as formatkey from public.tournaments");
    expect(rows.map((r) => r.id)).toEqual([publicTournamentId]);
    expect(rows[0]!.formatkey).toBe('open-8-1t');
  });

  it('la table de marque ne modifie pas la configuration du tournoi, l\'organisateur oui', async () => {
    expect(await as(SCORER, "update public.tournaments set setup = '{\"a\":1}' where id = $1 returning id", [tournamentId])).toHaveLength(0);
    expect(await as(ORGA, "update public.tournaments set setup = '{\"a\":1}' where id = $1 returning id", [tournamentId])).toHaveLength(1);
  });
});

describe('feuilles de match', () => {
  const full = `insert into public.match_sheets (tournament_id, team_id, players, referees, coach) values ($1, $2, '[{"last_name":"A","first_name":"B","licence":"PASS RUGBY1","captain":true}]', '[{"last_name":"R","first_name":"S","licence":"1123456789012","trained":true}]', '{"last_name":"C","first_name":"D","licence":"1123456789013","qualification":"D"}') returning referees, coach`;
  const players = '[{"last_name":"Dupont","first_name":"Léa","licence":"2123456789012"}]';
  const insert = (status = 'draft') => `insert into public.match_sheets (tournament_id, team_id, players, status) values ($1, $2, '${players}', '${status}') returning id`;

  beforeEach(async () => {
    await db.query("insert into public.registrations (tournament_id, team_id) values ($1, $2)", [tournamentId, teamId]);
  });

  it('le responsable crée la feuille de son équipe inscrite, brouillon ou envoyée, jamais vérifiée', async () => {
    expect(await as(MANAGER, insert('submitted'), [tournamentId, teamId])).toHaveLength(1);
  });

  it('refuse une feuille déjà vérifiée, une équipe non inscrite et un autre responsable', async () => {
    await rejected(MANAGER, insert('verified'), [tournamentId, teamId]);
    await rejected(MANAGER, insert(), [publicTournamentId, teamId]);
    await rejected(OTHER, insert(), [tournamentId, teamId]);
  });

  it("l'organisateur, la table de marque et le responsable lisent la feuille ; le public et un tiers non", async () => {
    await as(MANAGER, insert('submitted'), [tournamentId, teamId]);
    for (const user of [MANAGER, ORGA, SCORER, ADMIN]) expect(await as(user, 'select id from public.match_sheets'), user).toHaveLength(1);
    expect(await as(OTHER, 'select id from public.match_sheets')).toHaveLength(0);
    await rejected(null, 'select id from public.match_sheets');
  });

  it("l'organisateur vérifie (serveur : qui et quand) ; le responsable ne peut plus modifier ni vérifier lui-même", async () => {
    const id = (await as<{ id: string }>(MANAGER, insert('submitted'), [tournamentId, teamId]))[0]!.id;
    await rejected(MANAGER, "update public.match_sheets set status = 'verified' where id = $1 returning id", [id]);
    await as(ORGA, "update public.match_sheets set status = 'verified' where id = $1", [id]);
    const [row] = await as<{ status: string; verified_by: string; verified_at: string | null }>(ORGA, 'select status, verified_by, verified_at from public.match_sheets where id = $1', [id]);
    expect(row).toMatchObject({ status: 'verified', verified_by: ORGA });
    expect(row!.verified_at).not.toBeNull();
    expect(await as(MANAGER, "update public.match_sheets set players = '[]' where id = $1 returning id", [id])).toHaveLength(0);
    await as(ORGA, "update public.match_sheets set status = 'submitted' where id = $1", [id]);
    const [reopened] = await as<{ verified_by: string | null }>(ORGA, 'select verified_by from public.match_sheets where id = $1', [id]);
    expect(reopened!.verified_by).toBeNull();
    expect(await as(MANAGER, "update public.match_sheets set players = '[]' where id = $1 returning id", [id])).toHaveLength(1);
  });

  it("la table de marque lit mais ne modifie pas la feuille", async () => {
    const id = (await as<{ id: string }>(MANAGER, insert('submitted'), [tournamentId, teamId]))[0]!.id;
    expect(await as(SCORER, "update public.match_sheets set status = 'verified' where id = $1 returning id", [id])).toHaveLength(0);
  });

  it("enregistre les arbitres et l'entraîneur avec les joueurs", async () => {
    const [row] = await as<{ referees: { trained: boolean }[]; coach: { qualification: string } }>(MANAGER, full, [tournamentId, teamId]);
    expect(row!.referees[0]!.trained).toBe(true);
    expect(row!.coach.qualification).toBe('D');
  });

  it("une seule feuille par équipe et par tournoi", async () => {
    await as(MANAGER, insert(), [tournamentId, teamId]);
    await rejected(MANAGER, insert(), [tournamentId, teamId]);
  });
});

describe('migration des feuilles de match relançable', () => {
  it("peut être rejouée sans erreur, sur une table déjà créée sans arbitres ni entraîneur", async () => {
    const file = readFileSync(join(MIGRATIONS, '20261209090000_match_sheets.sql'), 'utf8');
    await db.exec(file);
    await db.exec('alter table public.match_sheets drop column referees, drop column coach');
    await db.exec(file);
    const cols = await db.query<{ column_name: string }>("select column_name from information_schema.columns where table_name = 'match_sheets' and column_name in ('referees', 'coach')");
    expect(cols.rows).toHaveLength(2);
    expect((await db.query<{ count: number }>("select count(*)::int as count from pg_policies where tablename = 'match_sheets'")).rows[0]!.count).toBe(4);
  });
});

describe('signatures', () => {
  const sig = "insert into public.match_signatures (tournament_id, match_id, role, strokes, width, height, score_home, score_away, signed_at, signed_by) values ($1, 'M1', 'home', '[[[1,2],[3,4]]]', 300, 120, 3, 2, now(), $2)";

  it("les deux arbitres signent chacun ; un rôle inconnu est refusé", async () => {
    await as(SCORER, sig.replace("'home'", "'referee'"), [tournamentId, SCORER]);
    await as(SCORER, sig.replace("'home'", "'referee2'"), [tournamentId, SCORER]);
    expect(await as(ADMIN, 'select role from public.match_signatures order by role')).toEqual([{ role: 'referee' }, { role: 'referee2' }]);
    await rejected(SCORER, sig.replace("'home'", "'referee3'"), [tournamentId, SCORER]);
  });

  it("la table de marque, l'organisateur et l'administrateur signent ; ni le public ni un tiers", async () => {
    await as(SCORER, sig, [tournamentId, SCORER]);
    await as(ORGA, "update public.match_signatures set score_home = 4 where match_id = 'M1'");
    expect(await as(ADMIN, 'select * from public.match_signatures')).toHaveLength(1);
    await rejected(OTHER, sig.replace("'M1', 'home'", "'M2', 'home'"), [tournamentId, OTHER]);
    await rejected(null, 'select * from public.match_signatures');
    expect(await as(OTHER, 'select * from public.match_signatures')).toHaveLength(0);
  });

  it("une signature ne peut pas être attribuée à un autre signataire ni supprimée", async () => {
    await rejected(SCORER, sig, [tournamentId, ORGA]);
    await as(SCORER, sig, [tournamentId, SCORER]);
    await rejected(SCORER, 'delete from public.match_signatures');
    await rejected(ADMIN, 'delete from public.match_signatures');
  });

  it("le responsable d'équipe signe sa feuille, et l'organisateur la lit", async () => {
    await db.query("insert into public.registrations (tournament_id, team_id) values ($1, $2)", [tournamentId, teamId]);
    const id = (await as<{ id: string }>(MANAGER, "insert into public.match_sheets (tournament_id, team_id, status, signature) values ($1, $2, 'submitted', '{\"strokes\":[],\"width\":300,\"height\":120,\"content_hash\":\"abc\"}') returning id", [tournamentId, teamId]))[0]!.id;
    const [row] = await as<{ signature: { content_hash: string } }>(ORGA, 'select signature from public.match_sheets where id = $1', [id]);
    expect(row!.signature.content_hash).toBe('abc');
  });

  it('la migration est relançable', async () => {
    const file = readFileSync(join(MIGRATIONS, '20261209120000_signatures.sql'), 'utf8');
    await db.exec(file);
    await db.exec(file);
  });
});

describe('désignation de la table de marque', () => {
  const NEW = '00000000-0000-0000-0000-0000000000a1';
  beforeEach(async () => {
    await db.query("insert into auth.users (id, email) values ($1, 'marque@club.fr')", [NEW]);
  });

  it("l'organisateur du tournoi désigne une table de marque par e-mail, la liste et la retire", async () => {
    expect(await as(ORGA, "select public.assign_scorer($1, 'Marque@Club.fr') as r", [tournamentId])).toEqual([{ r: null }]);
    const list = await as<{ role_id: string; email: string }>(ORGA, 'select * from public.tournament_scorers($1)', [tournamentId]);
    expect(list.map((x) => x.email).sort()).toContain('marque@club.fr');
    await as(ORGA, 'select public.remove_scorer($1)', [list.find((x) => x.email === 'marque@club.fr')!.role_id]);
    expect((await as<{ email: string }>(ORGA, 'select * from public.tournament_scorers($1)', [tournamentId])).map((x) => x.email)).not.toContain('marque@club.fr');
  });

  it("un compte inconnu renvoie un message, un tiers ou la table de marque sont refusés", async () => {
    const [r] = await as<{ r: string }>(ADMIN, "select public.assign_scorer($1, 'personne@club.fr') as r", [tournamentId]);
    expect(r!.r).toContain("doit d'abord se connecter");
    await rejected(OTHER, "select public.assign_scorer($1, 'marque@club.fr')", [tournamentId]);
    await rejected(SCORER, "select public.assign_scorer($1, 'marque@club.fr')", [tournamentId]);
    await rejected(null, "select public.assign_scorer($1, 'marque@club.fr')", [tournamentId]);
    expect(await as(OTHER, 'select * from public.tournament_scorers($1)', [tournamentId])).toHaveLength(0);
  });

  it("l'organisateur d'un autre tournoi ne peut pas désigner ici", async () => {
    await rejected(ORGA, "select public.assign_scorer($1, 'marque@club.fr')", [publicTournamentId]);
  });

  it('la migration est relançable', async () => {
    const file = readFileSync(join(MIGRATIONS, '20261209150000_scorer_assignment.sql'), 'utf8');
    await db.exec(file);
    await db.exec(file);
  });
});

describe('lieu du tournoi', () => {
  it("l'organisateur renseigne le lieu, le public le lit sur un tournoi publié, un tiers ne le modifie pas", async () => {
    await as(ORGA, "update public.tournaments set venue = 'Stade Jean-Bouin' where id = $1", [tournamentId]);
    await db.query("update public.tournaments set venue = 'Stade Charléty' where id = $1", [publicTournamentId]);
    expect(await as(null, 'select venue from public.tournaments')).toEqual([{ venue: 'Stade Charléty' }]);
    expect(await as(ORGA, 'select venue from public.tournaments where id = $1', [tournamentId])).toEqual([{ venue: 'Stade Jean-Bouin' }]);
    expect(await as(OTHER, "update public.tournaments set venue = 'X' where id = $1 returning id", [publicTournamentId])).toHaveLength(0);
  });

  it('la migration est relançable', async () => {
    const file = readFileSync(join(MIGRATIONS, '20261209170000_tournament_venue.sql'), 'utf8');
    await db.exec(file);
    await db.exec(file);
  });
});

describe('migration du second arbitre', () => {
  it('est relançable', async () => {
    const file = readFileSync(join(MIGRATIONS, '20261209190000_signature_second_referee.sql'), 'utf8');
    await db.exec(file);
    await db.exec(file);
  });
});

describe("annulation d'une inscription retenue", () => {
  it("un responsable ne peut plus annuler une équipe retenue par l'administrateur", async () => {
    await db.query("insert into public.teams (club_id, name, category, manager_id) values ($1, 'Ours', 'OPEN_M', $2)", [clubId, MANAGER]);
    const team = (await db.query<{ id: string }>("select id from public.teams where name = 'Ours'")).rows[0]!.id;
    await as(MANAGER, 'insert into public.registrations (tournament_id, team_id) values ($1, $2)', [tournamentId, team]);
    await as(ADMIN, "update public.registrations set status = 'accepted' where team_id = $1", [team]);
    expect(await as(MANAGER, 'delete from public.registrations where team_id = $1 returning id', [team])).toHaveLength(0);
    await as(ADMIN, "update public.registrations set status = 'registered' where team_id = $1", [team]);
    expect(await as(MANAGER, 'delete from public.registrations where team_id = $1 returning id', [team])).toHaveLength(1);
  });

  it('la migration est relançable', async () => {
    const file = readFileSync(join(MIGRATIONS, '20261210100000_registration_cancel_pending.sql'), 'utf8');
    await db.exec(file);
    await db.exec(file);
  });
});

describe('gestion des comptes', () => {
  beforeEach(async () => {
    await db.query("update public.profiles set email = 'x@club.fr' where id = $1", [OTHER]);
  });

  it("l'administrateur liste les comptes, un autre utilisateur est refusé", async () => {
    const rows = await as<{ id: string; email: string }>(ADMIN, 'select * from public.admin_accounts()');
    expect(rows.map((r) => r.id)).toContain(OTHER);
    await rejected(OTHER, 'select * from public.admin_accounts()');
    await rejected(null, 'select * from public.admin_accounts()');
  });

  it("nomme et retire un administrateur, sans retirer le dernier ni soi-même", async () => {
    expect(await as(ADMIN, 'select public.set_admin($1, true) as r', [OTHER])).toEqual([{ r: null }]);
    expect(await as(ADMIN, 'select public.set_admin($1, true) as r', [OTHER])).toEqual([{ r: null }]);
    expect((await as<{ r: string }>(ADMIN, 'select public.set_admin($1, false) as r', [ADMIN]))[0]!.r).toContain('propre rôle');
    expect(await as(ADMIN, 'select public.set_admin($1, false) as r', [OTHER])).toEqual([{ r: null }]);
    expect((await as<{ r: string }>(ADMIN, 'select public.set_admin($1, false) as r', [ADMIN]))[0]!.r).toContain('propre rôle');
    await rejected(OTHER, 'select public.set_admin($1, true)', [OTHER]);
  });

  it("le dernier administrateur ne peut pas être retiré par un autre administrateur supprimé", async () => {
    await as(ADMIN, 'select public.set_admin($1, true)', [OTHER]);
    await as(OTHER, 'select public.set_admin($1, false)', [ADMIN]);
    expect((await as<{ r: string }>(OTHER, 'select public.set_admin($1, false) as r', [OTHER]))[0]!.r).toContain('propre rôle');
    expect((await db.query("select count(*)::int as n from public.user_roles where role = 'admin'")).rows).toEqual([{ n: 1 }]);
  });

  it("renomme un compte", async () => {
    await as(ADMIN, "update public.profiles set display_name = 'Camille' where id = $1", [OTHER]);
    expect((await db.query<{ display_name: string }>('select display_name from public.profiles where id = $1', [OTHER])).rows[0]!.display_name).toBe('Camille');
    await as(MANAGER, "update public.profiles set display_name = 'Pirate' where id = $1", [OTHER]);
    expect((await db.query<{ display_name: string }>('select display_name from public.profiles where id = $1', [OTHER])).rows[0]!.display_name).toBe('Camille');
  });

  it("supprime un compte libre, refuse soi-même, un compte qui gère des équipes ou un tiers", async () => {
    expect(await as(ADMIN, 'select public.delete_account($1) as r', [OTHER])).toEqual([{ r: null }]);
    expect((await db.query('select 1 from public.profiles where id = $1', [OTHER])).rows).toHaveLength(0);
    expect((await as<{ r: string }>(ADMIN, 'select public.delete_account($1) as r', [ADMIN]))[0]!.r).toContain('propre compte');
    await db.query("insert into public.teams (club_id, name, category, manager_id) values ($1, 'Ours', 'OPEN_M', $2)", [clubId, MANAGER]);
    expect((await as<{ r: string }>(ADMIN, 'select public.delete_account($1) as r', [MANAGER]))[0]!.r).toContain('gère des équipes');
    expect((await db.query('select 1 from public.profiles where id = $1', [MANAGER])).rows).toHaveLength(1);
    await rejected(ORGA, 'select public.delete_account($1)', [SCORER]);
  });

  it('la migration est relançable', async () => {
    const file = readFileSync(join(MIGRATIONS, '20261210090000_admin_accounts.sql'), 'utf8');
    await db.exec(file);
    await db.exec(file);
  });
});

describe("statut des inscriptions réservé à l'administrateur", () => {
  it('la migration est relançable', async () => {
    const file = readFileSync(join(MIGRATIONS, '20261210120000_registration_status_admin.sql'), 'utf8');
    await db.exec(file);
    await db.exec(file);
  });
});

describe("clôture d'un tournoi et validation des résultats", () => {
  const state = async () => (await db.query<{ closed: boolean; validated: boolean }>('select closed_at is not null as closed, results_validated_at is not null as validated from public.tournaments where id = $1', [tournamentId])).rows[0]!;

  it("l'organisateur clôture, la table de marque et un tiers sont refusés", async () => {
    await rejected(SCORER, 'select public.close_tournament($1)', [tournamentId]);
    await rejected(OTHER, 'select public.close_tournament($1)', [tournamentId]);
    expect(await as(ORGA, 'select public.close_tournament($1) as r', [tournamentId])).toEqual([{ r: null }]);
    expect(await state()).toEqual({ closed: true, validated: false });
  });

  it("seul l'administrateur valide, y compris par une écriture directe", async () => {
    await as(ORGA, 'select public.close_tournament($1)', [tournamentId]);
    await rejected(ORGA, 'select public.validate_results($1)', [tournamentId]);
    await rejected(ORGA, 'update public.tournaments set results_validated_at = now() where id = $1', [tournamentId]);
    expect(await as(ADMIN, 'select public.validate_results($1) as r', [tournamentId])).toEqual([{ r: null }]);
    expect(await state()).toEqual({ closed: true, validated: true });
  });

  it("l'organisateur rouvre avant la validation, plus après", async () => {
    await as(ORGA, 'select public.close_tournament($1)', [tournamentId]);
    expect(await as(ORGA, 'select public.reopen_tournament($1) as r', [tournamentId])).toEqual([{ r: null }]);
    expect(await state()).toEqual({ closed: false, validated: false });
    await as(ORGA, 'select public.close_tournament($1)', [tournamentId]);
    await as(ADMIN, 'select public.validate_results($1)', [tournamentId]);
    expect((await as<{ r: string }>(ORGA, 'select public.reopen_tournament($1) as r', [tournamentId]))[0]!.r).toContain('déjà validés');
    expect(await as(ADMIN, 'select public.reopen_tournament($1) as r', [tournamentId])).toEqual([{ r: null }]);
    expect(await state()).toEqual({ closed: false, validated: false });
  });

  it('la migration est relançable', async () => {
    const file = readFileSync(join(MIGRATIONS, '20261210110000_tournament_closure.sql'), 'utf8');
    await db.exec(file);
    await db.exec(file);
  });
});

describe("cadre du tournoi réservé à l'administrateur", () => {
  it("l'organisateur change le programme, le lieu et les horaires, pas la date, la publication ni les inscriptions", async () => {
    expect(await as(ORGA, "update public.tournaments set setup = '{}'::jsonb, venue = 'Stade', start_minutes = 600, half_minutes = 6 where id = $1 returning 1 as ok", [tournamentId])).toEqual([{ ok: 1 }]);
    await rejected(ORGA, 'update public.tournaments set published = not published where id = $1', [tournamentId]);
    await rejected(ORGA, "update public.tournaments set registration_closes_at = now() + interval '1 day', registration_opens_at = now() where id = $1", [tournamentId]);
    await rejected(ORGA, "update public.tournaments set name = 'Autre' where id = $1", [tournamentId]);
    await rejected(ORGA, 'update public.tournaments set max_teams = 4 where id = $1', [tournamentId]);
  });

  it("l'administrateur garde la main ; une écriture sans changement passe", async () => {
    expect(await as(ADMIN, "update public.tournaments set published = true, name = 'Renommé' where id = $1 returning 1 as ok", [tournamentId])).toEqual([{ ok: 1 }]);
    expect(await as(ORGA, 'update public.tournaments set published = true where id = $1 returning 1 as ok', [tournamentId])).toEqual([{ ok: 1 }]);
  });

  it('la clôture par l\'organisateur reste possible', async () => {
    expect(await as(ORGA, 'select public.close_tournament($1) as r', [tournamentId])).toEqual([{ r: null }]);
  });

  it('la migration est relançable', async () => {
    const file = readFileSync(join(MIGRATIONS, '20261210130000_tournament_admin_columns.sql'), 'utf8');
    await db.exec(file);
    await db.exec(file);
  });
});

describe("effectif d'une équipe", () => {
  const add = "insert into public.team_roster (team_id, kind, last_name, first_name, licence) values ($1, 'player', 'Durand', 'Léa', '2001052123456')";

  it("le responsable gère l'effectif de son équipe, pas celui des autres", async () => {
    await as(MANAGER, add, [teamId]);
    expect(await as(MANAGER, 'select 1 from public.team_roster where team_id = $1', [teamId])).toHaveLength(1);
    expect(await as(OTHER, 'select 1 from public.team_roster where team_id = $1', [teamId])).toHaveLength(0);
    await rejected(OTHER, add, [teamId]);
    expect(await as(OTHER, 'delete from public.team_roster where team_id = $1 returning id', [teamId])).toHaveLength(0);
    expect(await as(MANAGER, 'delete from public.team_roster where team_id = $1 returning id', [teamId])).toHaveLength(1);
  });

  it("l'organisateur d'un tournoi où l'équipe est inscrite lit l'effectif, sans le modifier", async () => {
    await as(MANAGER, add, [teamId]);
    expect(await as(ORGA, 'select 1 from public.team_roster where team_id = $1', [teamId])).toHaveLength(0);
    await as(MANAGER, 'insert into public.registrations (tournament_id, team_id) values ($1, $2)', [tournamentId, teamId]);
    expect(await as(ORGA, 'select 1 from public.team_roster where team_id = $1', [teamId])).toHaveLength(1);
    await rejected(ORGA, add.replace('Léa', 'Eva').replace('2001052123456', ''), [teamId]);
  });

  it('refuse une personne en double et une ligne vide', async () => {
    await as(MANAGER, add, [teamId]);
    await rejected(MANAGER, add, [teamId]);
    await rejected(MANAGER, "insert into public.team_roster (team_id, kind) values ($1, 'player')", [teamId]);
    const pass = "insert into public.team_roster (team_id, kind, last_name, first_name, licence) values ($1, 'player', $2, 'X', 'PASS RUGBY1')";
    await as(MANAGER, pass, [teamId, 'Un']);
    await as(MANAGER, pass, [teamId, 'Deux']);
    await rejected(MANAGER, pass, [teamId, 'Un']);
  });

  it('la migration est relançable', async () => {
    const file = readFileSync(join(MIGRATIONS, '20261210140000_team_roster.sql'), 'utf8');
    await db.exec(file);
    await db.exec(file);
  });
});

describe('tournoi validé : figé', () => {
  const insert = "insert into public.tournament_events (id, tournament_id, event, at) values (gen_random_uuid(), $1, '{\"type\":\"score_entered\"}', now())";

  it("l'organisateur ne rouvre plus par l'API un tournoi validé, l'administrateur si", async () => {
    await as(ORGA, 'select public.close_tournament($1)', [tournamentId]);
    await as(ADMIN, 'select public.validate_results($1)', [tournamentId]);
    await rejected(ORGA, 'update public.tournaments set closed_at = null where id = $1', [tournamentId]);
    await rejected(ORGA, 'update public.tournaments set closed_by = null where id = $1', [tournamentId]);
    expect(await as(ORGA, 'select public.reopen_tournament($1) as r', [tournamentId])).toEqual([{ r: expect.stringContaining('déjà validés') }]);
    expect(await as(ADMIN, 'update public.tournaments set closed_at = null where id = $1 returning id', [tournamentId])).toHaveLength(1);
  });

  it("avant la validation, l'organisateur peut encore rouvrir directement ; après, plus de score sauf l'administrateur", async () => {
    await as(ORGA, 'select public.close_tournament($1)', [tournamentId]);
    expect(await as(ORGA, 'update public.tournaments set closed_at = null where id = $1 returning id', [tournamentId])).toHaveLength(1);
    expect(await as(ORGA, insert + ' returning id', [tournamentId])).toHaveLength(1);
    await as(ADMIN, 'select public.validate_results($1)', [tournamentId]);
    await rejected(ORGA, insert, [tournamentId]);
    await rejected(SCORER, insert, [tournamentId]);
    expect(await as(ADMIN, insert + ' returning id', [tournamentId])).toHaveLength(1);
  });

  it('la migration est relançable', async () => {
    const file = readFileSync(join(MIGRATIONS, '20261210150000_validated_results_frozen.sql'), 'utf8');
    await db.exec(file);
    await db.exec(file);
  });
});
