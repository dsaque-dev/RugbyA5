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

describe('script de la saison 2026/2027', () => {
  it('crée le calendrier, les clubs et les tournois attribués, et peut être relancé sans doublon', async () => {
    const db = new PGlite();
    await db.exec(SUPABASE_STUB);
    for (const f of readdirSync(join(ROOT, 'migrations')).sort()) await db.exec(readFileSync(join(ROOT, 'migrations', f), 'utf8'));
    const seed = readFileSync(join(ROOT, 'seed/saison_2026_2027.sql'), 'utf8');
    await db.exec(seed);
    await db.exec(seed);

    const count = async (sql: string) => Number((await db.query<{ n: string }>(sql)).rows[0]!.n);
    expect(await count("select count(*) n from public.season_dates")).toBe(17);
    expect(await count("select count(*) n from public.season_dates where kind = 'open'")).toBe(10);
    expect(await count("select count(*) n from public.season_dates where kind = 'feria'")).toBe(6);
    expect(await count("select count(*) n from public.tournaments where category is null")).toBe(6);
    expect(await count("select count(*) n from public.tournaments")).toBe(61);
    // D1 : pas de tournoi féminin ni +35 masculin ni +50 attribué à ce jour
    expect(await count("select count(*) n from public.tournaments t join public.season_dates d on d.id = t.season_date_id where d.kind = 'open' and d.round_number = 1")).toBe(3);
    expect(await count("select count(*) n from public.clubs where code not like 'PROV-%'")).toBe(0);
  });
});
