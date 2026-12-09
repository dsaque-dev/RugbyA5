import { TestBed } from '@angular/core/testing';
import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { SUPABASE_CLIENT } from './account.service';
import type { Signature } from './signature';
import type { StoredTournament } from './storage';
import { TournamentService } from './tournament.service';
import { TournamentSync } from './tournament-sync';

const sig: Signature = { strokes: [[[1, 1], [5, 9], [10, 3], [20, 8], [30, 2]]], width: 320, height: 140 };

const stored = (extra: Partial<StoredTournament> = {}): StoredTournament => ({
  id: 'T', name: 'Test', date: '2026-12-06', formatKey: 'open-4',
  assignment: { 'A.1': 't1', 'A.2': 't2', 'A.3': 't3', 'A.4': 't4' },
  teams: ['t1', 't2', 't3', 't4'].map((id) => ({ id, name: id.toUpperCase() })),
  halfMinutes: 7, transitionMinutes: 2, startMinutes: 585, seed: 1, createdAt: '2026-12-01T00:00:00Z', ...extra,
});

/** Base minimale pour les signatures : mémorise ce qui est envoyé, renvoie ce qu'on lui donne. */
function fakeClient(remote: unknown[] = []) {
  const upserts: { table: string; rows: unknown[] }[] = [];
  const client = {
    auth: { getSession: async () => ({ data: { session: {} } }) },
    from: (table: string) => ({
      select: () => ({
        eq: () => ({ order: async () => ({ data: [], error: null }), then: (r: (v: unknown) => void) => r({ data: table === 'match_signatures' ? remote : [], error: null }) }),
      }),
      upsert: async (rows: unknown[]) => {
        upserts.push({ table, rows });
        return { error: null };
      },
      update: () => ({ eq: async () => ({ error: null }) }),
    }),
  };
  return { client, upserts };
}

function setup(remote: unknown[] = []) {
  (globalThis as { indexedDB: unknown }).indexedDB = new IDBFactory();
  const f = fakeClient(remote);
  TestBed.configureTestingModule({ providers: [{ provide: SUPABASE_CLIENT, useValue: f.client }] });
  return { svc: TestBed.inject(TournamentService), sync: TestBed.inject(TournamentSync), upserts: f.upserts };
}

describe('signatures de match : tournoi', () => {
  it('signer demande un score ; la signature est valable puis caduque si le score change', async () => {
    const { svc } = setup();
    await svc.create(stored());
    const id = svc.state()!.matches[0]!.id;
    expect(await svc.sign(id, 'home', sig)).toContain('score');
    await svc.enterScore(id, 3, 2);
    expect(await svc.sign(id, 'home', sig)).toBeNull();
    expect(await svc.sign(id, 'referee', sig)).toBeNull();
    expect(await svc.sign(id, 'referee2', sig)).toBeNull();
    expect(svc.state()!.matches[0]!.signatures).toEqual({ home: 'valid', referee: 'valid', referee2: 'valid' });
    expect(svc.signatureOf(id, 'home')?.score).toEqual({ home: 3, away: 2 });
    await svc.enterScore(id, 3, 3);
    expect(svc.state()!.matches[0]!.signatures).toEqual({ home: 'outdated', referee: 'outdated', referee2: 'outdated' });
    await svc.sign(id, 'home', sig);
    expect(svc.state()!.matches[0]!.signatures).toEqual({ home: 'valid', referee: 'outdated', referee2: 'outdated' });
  });

  it('le journal ne contient que le repère « signé », jamais le tracé', async () => {
    const { svc } = setup();
    await svc.create(stored());
    const id = svc.state()!.matches[0]!.id;
    await svc.enterScore(id, 1, 0);
    await svc.sign(id, 'away', sig);
    const events = await svc.store.listEvents('T');
    const signed = events.find((e) => e.type === 'match_signed');
    expect(signed).toMatchObject({ matchId: id, role: 'away', home: 1, away: 0 });
    expect(JSON.stringify(events)).not.toContain('strokes');
  });

  it('une signature reste sur l\'appareil et se relit à la réouverture du tournoi', async () => {
    const { svc } = setup();
    await svc.create(stored());
    const id = svc.state()!.matches[0]!.id;
    await svc.enterScore(id, 2, 1);
    await svc.sign(id, 'home', sig);
    svc.close();
    await svc.open('T');
    expect(svc.signatureOf(id, 'home')?.signature.strokes).toEqual(sig.strokes);
  });

  it('un tournoi consulté en lecture seule ne peut pas être signé', async () => {
    const { svc } = setup();
    await svc.create(stored());
    svc.readOnly.set(true);
    expect(await svc.sign('M1', 'home', sig)).toBe('Aucun tournoi ouvert.');
  });
});

describe('signatures de match : synchronisation', () => {
  const local = (extra = {}) => ({ id: 'T:M1:home', tournamentId: 'T', matchId: 'M1', role: 'home' as const, signature: sig, score: { home: 3, away: 2 }, signedAt: '2026-12-06T10:00:00Z', synced: false, ...extra });

  it('envoie les signatures non envoyées, une seule fois', async () => {
    const { sync, upserts } = setup();
    const t = stored({ dbTournamentId: 'db1' });
    const first = await sync.syncSignatures(t, [local()]);
    expect(first.pushed).toEqual(['T:M1:home']);
    expect(upserts[0]!.table).toBe('match_signatures');
    expect(upserts[0]!.rows[0]).toMatchObject({ tournament_id: 'db1', match_id: 'M1', role: 'home', score_home: 3, score_away: 2 });
    const second = await sync.syncSignatures(t, [local({ synced: true })]);
    expect(second.pushed).toEqual([]);
    expect(upserts).toHaveLength(1);
  });

  it('reçoit une signature d\'un autre appareil, la plus récente l\'emporte', async () => {
    const remote = [
      { match_id: 'M1', role: 'home', strokes: sig.strokes, width: 320, height: 140, score_home: 3, score_away: 2, signed_at: '2026-12-06T11:00:00Z' },
      { match_id: 'M1', role: 'away', strokes: sig.strokes, width: 320, height: 140, score_home: 3, score_away: 2, signed_at: '2026-12-06T09:00:00Z' },
    ];
    const { sync } = setup(remote);
    const res = await sync.syncSignatures(stored({ dbTournamentId: 'db1' }), [local({ synced: true }), { ...local({ synced: true }), id: 'T:M1:away', role: 'away' as const, signedAt: '2026-12-06T10:00:00Z' }]);
    expect(res.received.map((s) => s.id)).toEqual(['T:M1:home']); // l'arbitre plus ancienne en base n'écrase pas la locale
    expect(res.received[0]).toMatchObject({ signedAt: '2026-12-06T11:00:00Z', synced: true });
  });

  it('un tournoi sans lien avec la base n\'envoie rien', async () => {
    const { sync, upserts } = setup();
    expect(await sync.syncSignatures(stored(), [local()])).toEqual({ pushed: [], received: [], error: null });
    expect(upserts).toHaveLength(0);
  });
});

describe('envoi en fond des autres tournois', () => {
  it("envoie les scores d'un tournoi lié non ouvert, sans l'ouvrir", async () => {
    const { svc, upserts } = setup();
    const today = new Date().toISOString().slice(0, 10);
    await svc.create(stored({ id: 'A', dbTournamentId: 'DB-A', date: today }));
    await svc.enterScore(svc.state()!.matches[0]!.id, 2, 1);
    await svc.create(stored({ id: 'B', dbTournamentId: 'DB-B', date: today }));
    upserts.length = 0;
    await svc.syncBackground();
    const sent = upserts.filter((u) => u.table === 'tournament_events').flatMap((u) => u.rows as { tournament_id: string }[]);
    expect(sent.some((r) => r.tournament_id === 'DB-A')).toBe(true);
  });
});
