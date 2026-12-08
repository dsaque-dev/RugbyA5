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
  create table auth.users (id uuid primary key default gen_random_uuid(), raw_user_meta_data jsonb);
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
  tournamentId = (
    await db.query<{ id: string }>(
      `insert into public.tournaments (name, date, format_key, max_teams, registration_opens_at, registration_closes_at)
       values ('Privé', '2026-12-13', 'open-8-1t', 8, now() - interval '1 day', now() + interval '1 day') returning id`,
    )
  ).rows[0]!.id;
  publicTournamentId = (
    await db.query<{ id: string }>(
      "insert into public.tournaments (name, date, format_key, max_teams, published) values ('Public', '2026-12-13', 'open-4', 4, true) returning id",
    )
  ).rows[0]!.id;
  await db.query("insert into public.user_roles (user_id, role) values ($1, 'admin')", [ADMIN]);
  await db.query("insert into public.user_roles (user_id, role, tournament_id) values ($1, 'organizer', $2), ($3, 'scorer', $2)", [ORGA, tournamentId, SCORER]);
  teamId = (
    await db.query<{ id: string }>("insert into public.teams (club_id, name, category, manager_id) values ($1, 'Les Fous', 'MIXTE', $2) returning id", [clubId, MANAGER])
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
  it('crée son équipe mais pas avec un rang régional', async () => {
    await as(OTHER, "insert into public.teams (club_id, name, category) values ($1, 'Autres', 'P35')", [clubId]);
    await rejected(OTHER, "insert into public.teams (club_id, name, category, regional_rank) values ($1, 'Rang', 'P35', 1)", [clubId]);
  });

  it('ne voit que ses équipes', async () => {
    expect(await as(MANAGER, 'select * from public.teams')).toHaveLength(1);
    expect(await as(OTHER, 'select * from public.teams')).toHaveLength(0);
  });

  it('ne peut pas changer le rang régional, le club ni le responsable', async () => {
    await as(MANAGER, "update public.teams set name = 'Renommée' where id = $1", [teamId]);
    await rejected(MANAGER, 'update public.teams set regional_rank = 1 where id = $1', [teamId]);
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

  it('l\'organisateur voit les inscriptions et les équipes inscrites, et change le statut ; l\'heure reste figée', async () => {
    expect(await as(ORGA, 'select * from public.registrations')).toHaveLength(1);
    expect(await as(ORGA, 'select * from public.teams')).toHaveLength(1);
    expect(await as(ORGA, "update public.registrations set status = 'accepted' returning id")).toHaveLength(1);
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
    expect(await as(ORGA, "update public.tournaments set published = true where id = $1 returning id", [tournamentId])).toHaveLength(1);
    expect(await as(ORGA, "update public.tournaments set name = 'x' where id = $1 returning id", [publicTournamentId])).toHaveLength(0);
    await rejected(ORGA, "insert into public.tournaments (name, date, format_key, max_teams) values ('x', '2026-12-13', 'open-4', 4)");
  });
});

describe('administrateur', () => {
  it('gère clubs, tournois, rôles et rang régional', async () => {
    await as(ADMIN, "insert into public.clubs (code, name) values ('C999', 'Nouveau')");
    await as(ADMIN, "insert into public.tournaments (name, date, format_key, max_teams) values ('Nouveau', '2026-12-20', 'open-4', 4)");
    expect(await as(ADMIN, 'update public.teams set regional_rank = 3 returning id')).toHaveLength(1);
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
