import { describe, expect, it } from 'vitest';
import { regionalPoints, regionalStandings, type RegionalBase } from '../src/index.js';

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

/** Classements généraux officiels de la ligue après D3 : [équipe, points, différence d'essais, essais, participations], dans l'ordre publié. */
const P35: [string, number, number, number, number][] = [
  ['Les Tuches', 12, 38, 45, 2],
  ['Cougarachas', 9, 15, 33, 2],
  ['Cherry\'s', 5, 18, 24, 1],
  ['Jurassik Pack', 5, -8, 25, 2],
  ['MLSGP Five', 4, -4, 12, 1],
  ['Super 5', 3, 6, 15, 1],
  ['VRAC', 1, -11, 11, 1],
  ['Casoars', 1, -23, 7, 1],
  ['Jurassik Pack 2', 1, -31, 3, 1],
];
const MIXTE: [string, number, number, number, number][] = [
  ['5 du Lys', 18, 71, 85, 3],
  ['SwhoBees', 15, 63, 87, 3],
  ['Les Tuches', 14, 44, 67, 3],
  ['Intouch\'ables', 7, 4, 31, 2],
  ['Five N\'Roses', 6, -10, 52, 3],
  ['Hornet\'5', 5, 26, 29, 1],
  ['Tontons Brasseurs', 4, 3, 22, 1],
  ['Les Grands Ducs', 3, -3, 35, 2],
  ['PUC de Luxe', 3, -8, 11, 1],
  ['Super 5', 3, -9, 13, 1],
  ['Five Cochères', 3, -34, 16, 2],
  ['Cougarachas', 2, 2, 21, 1],
  ['La Pelloche', 2, -45, 10, 2],
  ['Les Cherry\'s', 1, -32, 2, 1],
  ['MLSGP Five', 1, -34, 5, 1],
  ['VRAC', 1, -37, 7, 1],
];
const M35: [string, number, number, number, number][] = [
  ['Cla\'Marre de Toi', 12, 9, 54, 3],
  ['Phoenix', 10, 25, 55, 3],
  ['Tontons Brasseurs', 8, 11, 26, 2],
  ['Lion\'s Five', 8, -10, 36, 3],
  ['5 du Lys', 7, -13, 34, 3],
  ['Cougarachas', 6, 17, 21, 1],
  ['Phoenix 2', 6, 9, 30, 2],
  ['Bretouch', 5, -2, 26, 2],
  ['Bachi Bouzouk', 4, -9, 35, 3],
  ['Cla\'Marre de Toi 2', 2, 0, 10, 1],
  ['Les Satellites', 2, -33, 15, 2],
  ['MLSGP Five', 1, -1, 14, 1],
  ['Lion\'s Five 2', 1, -19, 7, 1],
];

const asBase = (rows: [string, number, number, number, number][]): RegionalBase[] =>
  rows.map(([teamId, points, triesDiff, tries, participations]) => ({ teamId, points, triesDiff, tries, participations }));

describe('classements officiels de la ligue après D3', () => {
  it.each([['P35', P35], ['Mixte', MIXTE], ['Mixte +35', M35]] as const)('retrouve l\'ordre publié en %s (points puis différence d\'essais)', (_name, rows) => {
    // On mélange pour vérifier que le tri seul reconstruit l'ordre publié
    const shuffled = [...rows].reverse();
    const standings = regionalStandings([], asBase(shuffled));
    expect(standings.map((s) => s.teamId)).toEqual(rows.map((r) => r[0]));
    expect(standings.map((s) => s.rank)).toEqual(rows.map((_r, i) => i + 1));
  });

  it('ajoute un nouvel open aux totaux : 6 points au vainqueur, essais cumulés', () => {
    const before = regionalStandings([], asBase(P35));
    expect(before[0]!.teamId).toBe('Les Tuches');
    const after = regionalStandings([[{ teamId: 'Cougarachas', place: 1, triesDiff: 10, tries: 12 }, { teamId: 'Les Tuches', place: 2, triesDiff: 5, tries: 9 }]], asBase(P35));
    const cougarachas = after.find((s) => s.teamId === 'Cougarachas')!;
    expect(cougarachas).toMatchObject({ points: 15, triesDiff: 25, tries: 45, tournaments: 3 });
    expect(after[0]!.teamId).toBe('Les Tuches');
    expect(after[0]).toMatchObject({ points: 17 });
  });
});
