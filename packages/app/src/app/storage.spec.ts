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
