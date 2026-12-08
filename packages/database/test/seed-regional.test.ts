import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(import.meta.dirname, '../../../supabase');

const SUPABASE_STUB = `
  create role anon nologin;
  create role authenticated nologin;
  create schema auth;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
`;

describe('classement régional après D3', () => {
  it('charge 54 équipes classées par catégorie, sans doublon au second lancement', async () => {
    const db = new PGlite();
    await db.exec(SUPABASE_STUB);
    for (const f of readdirSync(join(ROOT, 'migrations')).sort()) await db.exec(readFileSync(join(ROOT, 'migrations', f), 'utf8'));
    await db.query("insert into auth.users (id) values ('00000000-0000-0000-0000-000000000001')");
    await db.exec(readFileSync(join(ROOT, 'seed/saison_2026_2027.sql'), 'utf8'));
    const seed = readFileSync(join(ROOT, 'seed/classement_regional_post_d3.sql'), 'utf8');
    await db.exec(seed);
    await db.exec(seed);

    const rows = (await db.query<{ category: string; n: string }>('select category, count(*) n from public.regional_rankings group by category order by category')).rows;
    expect(rows.map((r) => [r.category, Number(r.n)])).toEqual([['M35', 13], ['MIXTE', 16], ['OPEN_F', 6], ['OPEN_M', 10], ['P35', 9]]);
    expect(Number((await db.query<{ n: string }>('select count(*) n from public.teams')).rows[0]!.n)).toBe(54);

    const top = (await db.query<{ name: string; club: string; points: string; tries_diff: number; participations: number }>(
      "select t.name, c.name club, r.points, r.tries_diff, r.participations from public.regional_rankings r join public.teams t on t.id = r.team_id join public.clubs c on c.id = t.club_id where r.category = 'OPEN_M' and r.rank = 1",
    )).rows[0]!;
    expect(Number((await db.query<{ n: string }>('select count(*) n from public.regional_base')).rows[0]!.n)).toBe(54);
    expect(top).toMatchObject({ name: 'Les Tuches', club: 'RCP XV', tries_diff: 60, participations: 3 });
    expect(Number(top.points)).toBe(18);
    // Un seul club RAC / Rueil et pas de doublon des clubs déjà attribués
    expect(Number((await db.query<{ n: string }>("select count(*) n from public.clubs where name in ('RAC Rugby', 'Antony Métro 92', 'RCP XV')")).rows[0]!.n)).toBe(3);
  });

  it('ne crée aucune équipe si aucun compte n\'existe encore', async () => {
    const db = new PGlite();
    await db.exec(SUPABASE_STUB);
    for (const f of readdirSync(join(ROOT, 'migrations')).sort()) await db.exec(readFileSync(join(ROOT, 'migrations', f), 'utf8'));
    await db.exec(readFileSync(join(ROOT, 'seed/saison_2026_2027.sql'), 'utf8'));
    await db.exec(readFileSync(join(ROOT, 'seed/classement_regional_post_d3.sql'), 'utf8'));
    expect(Number((await db.query<{ n: string }>('select count(*) n from public.teams')).rows[0]!.n)).toBe(0);
  });
});
