import { TestBed } from '@angular/core/testing';
import type { FinalPlace, TournamentState } from '@rugby-a5/tournament';
import { describe, expect, it } from 'vitest';
import { AccountService, SUPABASE_CLIENT } from './account.service';
import { countsForRegional, isComplete, openResultsFor } from './regional-results';
import type { StoredTournament } from './storage';

const tournament = (over: Partial<StoredTournament> = {}): StoredTournament => ({
  id: 'x', name: 'D5 Open masculin', date: '2026-12-13', category: 'OPEN_M', dateLabel: 'D5', season: '2026/2027',
  formatKey: 'open-4', assignment: {}, halfMinutes: 7, transitionMinutes: 2, startMinutes: 585, seed: 1, createdAt: '',
  teams: [
    { id: 't1', name: 'Bears', dbTeamId: 'db1' },
    { id: 't2', name: 'Cubs', dbTeamId: 'db2' },
    { id: 't3', name: 'Libre' },
  ],
  ...over,
});

const m = (id: string, home: string, away: string, hs: number, as: number) => ({ id, slot: 0, field: 1, stage: 'pool' as const, startMinutes: 0, status: 'played' as const, refereeIds: [], homeId: home, awayId: away, homeScore: hs, awayScore: as });
const state = { matches: [m('M1', 't1', 't2', 5, 2), m('M2', 't1', 't3', 3, 3), m('M3', 't2', 't3', 4, 1)], pools: [], warnings: [] } as unknown as TournamentState;
const ranking: FinalPlace[] = [{ place: 1, teamId: 't1' }, { place: 2, teamId: 't2' }, { place: 7, teamId: 't3' }];

describe('résultat d\'un open pour le classement régional', () => {
  it('ne concerne que les opens des catégories classées, rattachés à une date D', () => {
    expect(countsForRegional(tournament())).toBe(true);
    expect(countsForRegional(tournament({ category: 'M50' }))).toBe(false);
    expect(countsForRegional(tournament({ dateLabel: 'F3' }))).toBe(false);
    expect(countsForRegional({ dateLabel: 'D5' })).toBe(false);
  });

  it('calcule points, différence d\'essais et essais marqués ; ignore les équipes sans équipe de la base', () => {
    const o = openResultsFor(tournament(), state, ranking)!;
    expect(o.round).toBe(5);
    expect(o.rows).toEqual([
      { teamId: 'db1', name: 'Bears', place: 1, triesDiff: 3, tries: 8, points: 6 },
      { teamId: 'db2', name: 'Cubs', place: 2, triesDiff: 0, tries: 6, points: 5 },
    ]);
    expect(o.skipped).toEqual(['Libre']);
  });

  it('un tournoi est terminé quand tous les matchs sont joués', () => {
    expect(isComplete(state)).toBe(true);
    expect(isComplete({ ...state, matches: [...state.matches, { ...state.matches[0]!, status: 'ready' }] } as TournamentState)).toBe(false);
    expect(isComplete({ matches: [], pools: [], warnings: [] })).toBe(false);
  });
});

/** Mini base en mémoire pour vérifier le recalcul du classement. */
function fakeDb(tables: Record<string, Record<string, unknown>[]>) {
  const run = (table: string) => {
    let rows = tables[table] ?? (tables[table] = []);
    let op: 'select' | 'delete' = 'select';
    const filters: [string, unknown][] = [];
    const match = (r: Record<string, unknown>) => filters.every(([c, v]) => r[c] === v);
    const exec = () => {
      if (op === 'delete') tables[table] = rows = rows.filter((r) => !match(r));
      return { data: op === 'select' ? rows.filter(match) : null, error: null };
    };
    const b: Record<string, unknown> = {
      select: () => b,
      delete: () => ((op = 'delete'), b),
      eq: (c: string, v: unknown) => (filters.push([c, v]), b),
      insert: async (list: Record<string, unknown>[]) => (rows.push(...list), { error: null }),
      upsert: async (list: Record<string, unknown>[], o: { onConflict: string }) => {
        const keys = o.onConflict.split(',');
        for (const n of list) {
          const i = rows.findIndex((r) => keys.every((k) => r[k] === n[k]));
          if (i >= 0) rows[i] = n;
          else rows.push(n);
        }
        return { error: null };
      },
      then: (res: (v: unknown) => unknown) => Promise.resolve(exec()).then(res),
    };
    return b;
  };
  return { auth: { onAuthStateChange: () => ({}) }, from: run };
}

describe('recalcul du classement régional', () => {
  const key = { season_id: 's1', category: 'OPEN_M' };
  const base = [
    { ...key, team_id: 'db1', points: 18, tries_diff: 60, tries: 62, participations: 3, through_round: 3 },
    { ...key, team_id: 'db2', points: 8, tries_diff: -4, tries: 41, participations: 3, through_round: 3 },
  ];

  function setup() {
    const tables = { regional_base: structuredClone(base), open_results: [] as Record<string, unknown>[], regional_rankings: [] as Record<string, unknown>[] };
    TestBed.configureTestingModule({ providers: [{ provide: SUPABASE_CLIENT, useValue: fakeDb(tables) }] });
    const svc = TestBed.inject(AccountService);
    svc.seasons.set([{ id: 's1', label: '2026/2027', starts_on: '', ends_on: '', hosting_offers_close_on: null, season_dates: [] }]);
    // refresh() relit des tables absentes de la mini base : on neutralise
    svc.refresh = async () => undefined;
    return { svc, tables };
  }

  it('ajoute l\'open aux totaux de la ligue puis classe', async () => {
    const { svc, tables } = setup();
    const o = openResultsFor(tournament(), state, ranking)!;
    expect(await svc.publishOpenResult(o)).toBeNull();
    const r = tables.regional_rankings as { team_id: string; rank: number; points: number; tries_diff: number; participations: number; through_round: number }[];
    expect(r.find((x) => x.team_id === 'db1')).toMatchObject({ rank: 1, points: 24, tries_diff: 63, participations: 4, through_round: 5 });
    expect(r.find((x) => x.team_id === 'db2')).toMatchObject({ rank: 2, points: 13, participations: 4 });
  });

  it('renvoyer le même tournoi remplace ses résultats sans doublon', async () => {
    const { svc, tables } = setup();
    const o = openResultsFor(tournament(), state, ranking)!;
    await svc.publishOpenResult(o);
    await svc.publishOpenResult(o);
    expect(tables.open_results).toHaveLength(2);
    const r = tables.regional_rankings as { team_id: string; points: number }[];
    expect(r.find((x) => x.team_id === 'db1')!.points).toBe(24);
  });
});
