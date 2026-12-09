import { TestBed } from '@angular/core/testing';
import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { SUPABASE_CLIENT } from './account.service';
import type { StoredTournament } from './storage';
import { TournamentService } from './tournament.service';

const setupJson: StoredTournament = {
  id: 'local-ailleurs', name: 'D5 Open', date: '2026-12-13', formatKey: 'open-4',
  assignment: { 'A.1': 't1', 'A.2': 't2', 'A.3': 't3', 'A.4': 't4' },
  teams: ['t1', 't2', 't3', 't4'].map((id) => ({ id, name: id.toUpperCase() })),
  halfMinutes: 7, transitionMinutes: 2, startMinutes: 585, seed: 1, createdAt: '2026-12-01T00:00:00Z',
};
const events = [{ id: 'e1', type: 'score_entered', matchId: 'M1T1', home: 3, away: 1 }];

function client(published: boolean) {
  const query = (table: string): any => ({
    select: () => query(table),
    eq: () => query(table),
    order: () => query(table),
    maybeSingle: async () => ({ data: { id: 'DB1', setup: published ? setupJson : null }, error: null }),
    then: (res: (v: unknown) => void) => res({ data: table === 'tournament_events' ? events.map((event) => ({ event })) : [], error: null }),
  });
  return { auth: { getSession: async () => ({ data: { session: null } }) }, from: (t: string) => query(t), rpc: async () => ({ data: null, error: null }) };
}

function setup(published: boolean) {
  (globalThis as { indexedDB: unknown }).indexedDB = new IDBFactory();
  TestBed.configureTestingModule({ providers: [{ provide: SUPABASE_CLIENT, useValue: client(published) }] });
  return TestBed.inject(TournamentService);
}

describe('ouvrir un tournoi en saisie depuis la base', () => {
  it('charge le programme et les scores, puis ouvre en saisie', async () => {
    const svc = setup(true);
    expect(await svc.openForEntry('DB1')).toBe(true);
    expect(svc.readOnly()).toBe(false);
    expect(svc.current()?.dbTournamentId).toBe('DB1');
    expect(svc.list().map((t) => t.id)).toContain('DB1');
    expect((svc as unknown as { events: () => { id: string }[] }).events().map((e) => e.id)).toContain('e1');
  });

  it("reprend la copie de l'appareil quand il y en a une", async () => {
    const svc = setup(true);
    await svc.openForEntry('DB1');
    expect(await svc.openForEntry('DB1')).toBe(true);
    expect(svc.list().filter((t) => t.dbTournamentId === 'DB1')).toHaveLength(1);
  });

  it("refuse un tournoi dont le programme n'est pas publié", async () => {
    const svc = setup(false);
    expect(await svc.openForEntry('DB1')).toBe(false);
    expect(svc.list()).toHaveLength(0);
  });
});
