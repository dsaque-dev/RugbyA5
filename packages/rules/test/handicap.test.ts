import { describe, expect, it } from 'vitest';
import { FERIA_LEVELS, handicapBonus, type CategoryCode } from '../src/index.js';

/** Les 10 lignes de la grille de la ligue (classeurs feria), dans leur ordre d'origine. */
const LEAGUE_GRID: Array<[string, CategoryCode, CategoryCode, number, number]> = [
  ['Open / Fém = 0-5', 'OPEN_M', 'OPEN_F', 0, 5],
  ['Open / +35 = 0-1', 'OPEN_M', 'P35', 0, 1],
  ['Open / Mixte = 0-2', 'OPEN_M', 'MIXTE', 0, 2],
  ['+35 / Fém = 0-4', 'P35', 'OPEN_F', 0, 4],
  ['+35 / Mixte = 0-1', 'P35', 'MIXTE', 0, 1],
  ['Fém / Mixte = 3-0', 'OPEN_F', 'MIXTE', 3, 0],
  ['Mixte +35 / Open Fém = 0-2', 'M35', 'OPEN_F', 0, 2],
  ['Mixte +35 / +35 = 2-0', 'M35', 'P35', 2, 0],
  ['Mixte +35 / Mixte = 1-0', 'M35', 'MIXTE', 1, 0],
  ['Mixte +35 / Open Masc = 3-0', 'M35', 'OPEN_M', 3, 0],
];

describe('grille feria de la ligue', () => {
  it.each(LEAGUE_GRID)('%s', (_label, a, b, bonusA, bonusB) => {
    expect(handicapBonus(FERIA_LEVELS, a, b)).toEqual({ a: bonusA, b: bonusB });
  });

  const categories = Object.keys(FERIA_LEVELS) as CategoryCode[];

  it('est symétrique : inverser les équipes inverse les bonus', () => {
    for (const x of categories) {
      for (const y of categories) {
        const xy = handicapBonus(FERIA_LEVELS, x, y);
        const yx = handicapBonus(FERIA_LEVELS, y, x);
        expect(yx).toEqual({ a: xy.b, b: xy.a });
      }
    }
  });

  it('ne donne rien entre deux équipes de la même catégorie', () => {
    for (const c of categories) expect(handicapBonus(FERIA_LEVELS, c, c)).toEqual({ a: 0, b: 0 });
  });

  it('un seul côté reçoit des essais', () => {
    for (const x of categories) {
      for (const y of categories) {
        const { a, b } = handicapBonus(FERIA_LEVELS, x, y);
        expect(a === 0 || b === 0).toBe(true);
      }
    }
  });
});
