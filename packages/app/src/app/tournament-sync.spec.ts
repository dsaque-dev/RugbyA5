import { TestBed } from '@angular/core/testing';
import type { TournamentEvent } from '@rugby-a5/tournament';
import { describe, expect, it, vi } from 'vitest';
import { SUPABASE_CLIENT } from './account.service';
import type { StoredTournament } from './storage';
import { mergeEvents, TournamentSync } from './tournament-sync';

const ev = (id: string, at: string): TournamentEvent => ({ id, at, type: 'score_entered', matchId: 'M1', home: 1, away: 0 }) as TournamentEvent;

const stored: StoredTournament = {
  id: 'local',
  dbTournamentId: 'db1',
  name: 'D5 Open masculin',
  date: '2026-12-13',
  formatKey: 'open-8-1t',
  assignment: {},
  teams: [],
  halfMinutes: 7,
  transitionMinutes: 2,
  startMinutes: 585,
  seed: 1,
  createdAt: '2026-12-01T00:00:00Z',
};

/** Base minimale en mémoire : tournament_events et tournaments, avec session ou non. */
function fakeClient(opts: { session: boolean; remote: TournamentEvent[]; setup?: StoredTournament | null }) {
  const sent: unknown[] = [];
  const updates: unknown[] = [];
  const client = {
    auth: { getSession: async () => ({ data: { session: opts.session ? {} : null } }) },
    from: (table: string) => ({
      select: () => ({
        eq: () => ({
          order: async () => ({ data: opts.remote.map((event) => ({ event })), error: null }),
          maybeSingle: async () => ({ data: opts.setup === undefined ? null : { id: 'db1', setup: opts.setup }, error: null }),
        }),
      }),
      upsert: async (rows: unknown[]) => {
        sent.push(...rows);
        return { error: null };
      },
      update: (v: unknown) => ({
        eq: async () => {
          updates.push({ table, v });
          return { error: null };
        },
      }),
    }),
  };
  TestBed.configureTestingModule({ providers: [{ provide: SUPABASE_CLIENT, useValue: client }] });
  return { sync: TestBed.inject(TournamentSync), sent, updates };
}

describe('journal du tournoi : fusion', () => {
  it('garde chaque événement une fois, dans l\'ordre chronologique', () => {
    const merged = mergeEvents([ev('b', '2026-12-13T10:05:00Z'), ev('a', '2026-12-13T10:00:00Z')], [ev('a', '2026-12-13T10:00:00Z'), ev('c', '2026-12-13T10:10:00Z')]);
    expect(merged.map((e) => e.id)).toEqual(['a', 'b', 'c']);
  });
});

describe('synchronisation avec la base', () => {
  it('envoie les événements manquants, publie la configuration et reçoit les autres', async () => {
    const { sync, sent, updates } = fakeClient({ session: true, remote: [ev('a', '2026-12-13T10:00:00Z'), ev('r', '2026-12-13T10:20:00Z')] });
    const res = await sync.sync(stored, [ev('a', '2026-12-13T10:00:00Z'), ev('b', '2026-12-13T10:05:00Z')]);
    expect(res.error).toBeNull();
    expect((sent as { id: string }[]).map((r) => r.id)).toEqual(['b']);
    expect(updates).toHaveLength(1);
    expect((updates[0] as { v: Record<string, unknown> }).v).toMatchObject({ format_key: 'open-8-1t', start_minutes: 585 });
    expect(res.received.map((e) => e.id)).toEqual(['r']);
    expect(res.events?.map((e) => e.id)).toEqual(['a', 'b', 'r']);
    expect(sync.status()).toBe('ok');
  });

  it('sans connexion, ne synchronise pas et le dit', async () => {
    const { sync, sent } = fakeClient({ session: false, remote: [] });
    const res = await sync.sync(stored, [ev('a', '2026-12-13T10:00:00Z')]);
    expect(res.events).toBeNull();
    expect(res.error).toContain('Connecte-toi');
    expect(sent).toHaveLength(0);
    expect(sync.status()).toBe('signedout');
  });

  it("sans réseau, n'essaie pas d'envoyer et passe en hors connexion, puis reprend au retour", async () => {
    const { sync, sent } = fakeClient({ session: true, remote: [] });
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const off = await sync.sync(stored, [ev('a', '2026-12-13T10:00:00Z')]);
    expect(off.events).toBeNull();
    expect(sync.status()).toBe('offline');
    expect(sent).toHaveLength(0);
    online.mockReturnValue(true);
    const back = await sync.sync(stored, [ev('a', '2026-12-13T10:00:00Z')]);
    expect(back.error).toBeNull();
    expect(sent).toHaveLength(1);
    online.mockRestore();
  });

  it("un tournoi sans lien avec la base n'est pas synchronisé", async () => {
    const { sync } = fakeClient({ session: true, remote: [] });
    const { dbTournamentId: _omit, ...local } = stored;
    expect((await sync.sync(local, [])).events).toBeNull();
  });
});

describe('tournoi publié', () => {
  it('reconstruit le tournoi et son journal sans compte', async () => {
    const { sync } = fakeClient({ session: false, remote: [ev('a', '2026-12-13T10:00:00Z')], setup: { ...stored, id: 'autre' } });
    const found = await sync.fetchPublic('db1');
    expect(found?.tournament.id).toBe('db1');
    expect(found?.events.map((e) => e.id)).toEqual(['a']);
  });

  it("renvoie null tant que le programme n'est pas publié", async () => {
    const { sync } = fakeClient({ session: false, remote: [], setup: null });
    expect(await sync.fetchPublic('db1')).toBeNull();
  });
});
