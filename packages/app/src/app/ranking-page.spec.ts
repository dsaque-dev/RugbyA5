import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { AccountService, type Standing } from './account.service';
import { RankingPage } from './ranking-page';

const row = (over: Partial<Standing>): Standing => ({
  season_id: 's1', season_label: '2026/2027', season_starts_on: '2026-09-01', category: 'OPEN_M', team_id: 'a', team_name: 'A', club_name: 'Club', club_code: 'C',
  rank: 1, points: 18, tries_diff: 60, tries: 62, participations: 3, through_round: 3, ...over,
});

function setup(standings: Standing[]) {
  TestBed.configureTestingModule({ providers: [{ provide: AccountService, useValue: { standings: () => standings, loadStandings: async () => undefined } }] });
  return TestBed.createComponent(RankingPage).componentInstance as unknown as Record<string, any>;
}

describe('page du classement du championnat', () => {
  const standings = [
    row({ team_id: 'b', team_name: 'B', rank: 2, points: 8 }),
    row({ team_id: 'a', team_name: 'A', rank: 1 }),
    row({ team_id: 'f', team_name: 'F', category: 'OPEN_F', rank: 1 }),
    row({ team_id: 'old', team_name: 'Ancienne saison', season_starts_on: '2025-09-01', season_label: '2025/2026', rank: 1 }),
  ];

  it('montre la saison la plus récente, la catégorie choisie, dans l\'ordre du classement', () => {
    const c = setup(standings);
    expect(c['season']()).toBe('2026/2027');
    expect((c['rows']() as { team_name: string }[]).map((r) => r.team_name)).toEqual(['A', 'B']);
    c['category'].set('OPEN_F');
    expect((c['rows']() as { team_name: string }[]).map((r) => r.team_name)).toEqual(['F']);
    expect(c['throughRound']()).toBe(3);
  });

  it('une catégorie sans classement est vide', () => {
    const c = setup(standings);
    c['category'].set('M35');
    expect(c['rows']()).toEqual([]);
  });
});
