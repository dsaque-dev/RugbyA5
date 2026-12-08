import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { LocalStore, type StoredTournament } from './storage';

const tournament = (id: string, createdAt: string): StoredTournament => ({
  id, name: `Tournoi ${id}`, date: '2026-12-06', formatKey: 'open-4',
  assignment: { 'A.1': 't1', 'A.2': 't2', 'A.3': 't3', 'A.4': 't4' },
  teams: ['t1', 't2', 't3', 't4'].map((x) => ({ id: x, name: x.toUpperCase() })),
  halfMinutes: 7, transitionMinutes: 2, startMinutes: 585, seed: 1, createdAt,
});

describe('LocalStore (IndexedDB)', () => {
  it('enregistre et relit un tournoi, le plus récent en premier', async () => {
    const store = new LocalStore(new IDBFactory());
    await store.saveTournament(tournament('a', '2026-12-01T10:00:00Z'));
    await store.saveTournament(tournament('b', '2026-12-02T10:00:00Z'));
    expect((await store.listTournaments()).map((t) => t.id)).toEqual(['b', 'a']);
    expect((await store.getTournament('a'))?.name).toBe('Tournoi a');
  });

  it('garde le journal de chaque tournoi, trié, sans doublon d\'identifiant', async () => {
    const store = new LocalStore(new IDBFactory());
    await store.saveTournament(tournament('a', '2026-12-01T10:00:00Z'));
    await store.addEvent('a', { id: 'e2', at: '2026-12-06T10:05:00Z', type: 'score_entered', matchId: 'M1', home: 3, away: 1 });
    await store.addEvent('a', { id: 'e1', at: '2026-12-06T10:00:00Z', type: 'score_entered', matchId: 'M1', home: 1, away: 1 });
    await store.addEvent('a', { id: 'e1', at: '2026-12-06T10:00:00Z', type: 'score_entered', matchId: 'M1', home: 1, away: 1 });
    await store.addEvent('b', { id: 'e3', at: '2026-12-06T10:10:00Z', type: 'score_cleared', matchId: 'M2' });
    expect((await store.listEvents('a')).map((e) => e.id)).toEqual(['e1', 'e2']);
  });

  it('suppression : le tournoi et son journal disparaissent', async () => {
    const store = new LocalStore(new IDBFactory());
    await store.saveTournament(tournament('a', '2026-12-01T10:00:00Z'));
    await store.addEvent('a', { id: 'e1', at: 'x', type: 'score_cleared', matchId: 'M1' });
    await store.deleteTournament('a');
    expect(await store.getTournament('a')).toBeUndefined();
    expect(await store.listEvents('a')).toEqual([]);
  });
});

describe('signatures de match (IndexedDB)', () => {
  const sg = (role: 'home' | 'away' | 'referee') => ({
    id: `T:M1:${role}`, tournamentId: 'T', matchId: 'M1', role,
    signature: { strokes: [[[1, 1], [2, 2]]] as [number, number][][], width: 320, height: 140 },
    score: { home: 3, away: 2 }, signedAt: '2026-12-06T10:00:00Z', synced: false,
  });

  it('enregistre, remplace et relit les signatures d\'un tournoi, et les supprime avec lui', async () => {
    const store = new LocalStore(new IDBFactory());
    await store.saveTournament(tournament('T', '2026-12-01T10:00:00Z'));
    await store.saveSignature(sg('home'));
    await store.saveSignature(sg('referee'));
    await store.saveSignature({ ...sg('home'), score: { home: 4, away: 2 }, synced: true });
    const list = await store.listSignatures('T');
    expect(list).toHaveLength(2);
    expect(list.find((s) => s.role === 'home')).toMatchObject({ score: { home: 4, away: 2 }, synced: true });
    expect(await store.listSignatures('autre')).toEqual([]);
    await store.deleteTournament('T');
    expect(await store.listSignatures('T')).toEqual([]);
  });
});
