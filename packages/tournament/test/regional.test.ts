import { describe, expect, it } from 'vitest';
import { regionalPoints, regionalStandings } from '../src/index.js';

describe('points du classement régional', () => {
  it('6, 5, 4, 3, 2 puis 1 point pour toutes les autres équipes', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 12].map(regionalPoints)).toEqual([6, 5, 4, 3, 2, 1, 1, 1]);
  });
  it('refuse une place invalide', () => {
    expect(() => regionalPoints(0)).toThrow();
  });
});

describe('classement régional', () => {
  it('cumule les points des opens et classe', () => {
    const s = regionalStandings([
      [{ teamId: 'A', place: 1 }, { teamId: 'B', place: 2 }, { teamId: 'C', place: 7 }],
      [{ teamId: 'B', place: 1 }, { teamId: 'C', place: 3 }, { teamId: 'D', place: 6 }],
    ]);
    expect(s.map((r) => [r.teamId, r.points, r.rank])).toEqual([['B', 11, 1], ['A', 6, 2], ['C', 5, 3], ['D', 1, 4]]);
  });
  it('départage à points égaux par le nombre de premières places, puis de deuxièmes', () => {
    const s = regionalStandings([
      [{ teamId: 'A', place: 1 }, { teamId: 'B', place: 2 }],
      [{ teamId: 'A', place: 3 }, { teamId: 'B', place: 1 }],
      [{ teamId: 'A', place: 4 }, { teamId: 'B', place: 5 }],
    ]);
    expect(s.map((r) => [r.teamId, r.points, r.rank])).toEqual([['B', 13, 1], ['A', 13, 2]]);
  });
  it('égalité parfaite : même rang, le suivant saute', () => {
    const s = regionalStandings([[{ teamId: 'A', place: 1 }, { teamId: 'B', place: 1 }, { teamId: 'C', place: 3 }]]);
    expect(s.map((r) => r.rank)).toEqual([1, 1, 3]);
  });
});
