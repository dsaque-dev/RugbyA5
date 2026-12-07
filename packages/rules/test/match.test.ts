import { describe, expect, it } from 'vitest';
import { computeMatch, FERIA_RULES, OPEN_RULES } from '../src/index.js';
import { match } from './helpers.js';

function run(h: number, a: number) {
  const r = computeMatch(OPEN_RULES, match(h, a));
  if (!r) throw new Error('match non joué');
  return r;
}

describe('barème open', () => {
  it('victoire 4 points, défaite 0', () => {
    const r = run(3, 1);
    expect(r.home.matchPoints).toBe(4);
    expect(r.away.matchPoints).toBe(0);
    expect(r.winner).toBe('home');
  });

  it('nul : 2 points chacun, aucun bonus', () => {
    for (const s of [0, 2]) {
      const r = run(s, s);
      expect([r.home.matchPoints, r.away.matchPoints]).toEqual([2, 2]);
      expect([r.home.bonusOffensive, r.home.bonusDefensive, r.away.bonusOffensive, r.away.bonusDefensive]).toEqual([0, 0, 0, 0]);
      expect(r.winner).toBeNull();
    }
  });

  it.each([
    // écart, bonus offensif du vainqueur, bonus défensif du perdant
    [1, 0, 1],
    [2, 0, 1],
    [3, 0, 0],
    [4, 1, 0],
    [6, 1, 0],
  ])('écart de %i essais : bonus offensif %i, bonus défensif %i', (margin, off, def) => {
    const r = run(margin, 0);
    expect(r.home.bonusOffensive).toBe(off);
    expect(r.away.bonusDefensive).toBe(def);
    expect(r.home.bonusDefensive).toBe(0);
    expect(r.away.bonusOffensive).toBe(0);
  });

  it('retourne null tant que le match n’est pas joué', () => {
    expect(computeMatch(OPEN_RULES, match(undefined, undefined))).toBeNull();
    expect(computeMatch(OPEN_RULES, match(2, undefined))).toBeNull();
  });

  it('refuse un score invalide', () => {
    expect(() => computeMatch(OPEN_RULES, match(-1, 2))).toThrow(RangeError);
    expect(() => computeMatch(OPEN_RULES, match(1.5, 2))).toThrow(RangeError);
  });

  it('n’ajoute aucun essai en open', () => {
    const r = run(2, 1);
    expect(r.home.handicap).toBe(0);
    expect(r.home.score).toBe(2);
  });
});

describe('forfait', () => {
  it.each(['home', 'away'] as const)('forfait de %s : 5 points au vainqueur, 0 sans bonus', (side) => {
    const r = computeMatch(OPEN_RULES, match(undefined, undefined, { forfeit: side }));
    if (!r) throw new Error('attendu');
    const winner = side === 'home' ? r.away : r.home;
    const loser = side === 'home' ? r.home : r.away;
    expect(winner.matchPoints).toBe(5);
    expect(loser.matchPoints).toBe(0);
    expect(loser.forfeit).toBe(true);
    expect(winner.forfeit).toBe(false);
    expect([winner.bonusOffensive, winner.bonusDefensive, loser.bonusOffensive, loser.bonusDefensive]).toEqual([0, 0, 0, 0]);
    expect([r.home.score, r.away.score]).toEqual([0, 0]);
    expect(r.byForfeit).toBe(true);
  });

  it('le forfait prime sur un score saisi par erreur', () => {
    const r = computeMatch(OPEN_RULES, match(5, 0, { forfeit: 'home' }));
    expect(r?.away.matchPoints).toBe(5);
    expect(r?.home.score).toBe(0);
  });
});

describe('feria : points et bonus sur le score avec bonus', () => {
  it('ajoute les essais de la grille avant de calculer le résultat', () => {
    const r = computeMatch(FERIA_RULES, match(3, 1, { home: 'OPEN_M', away: 'OPEN_F' }));
    if (!r) throw new Error('attendu');
    expect([r.home.fieldScore, r.away.fieldScore]).toEqual([3, 1]);
    expect([r.home.handicap, r.away.handicap]).toEqual([0, 5]);
    expect([r.home.score, r.away.score]).toEqual([3, 6]);
    expect(r.winner).toBe('away');
    expect([r.home.matchPoints, r.away.matchPoints]).toEqual([0, 4]);
  });

  it('bonus défensif calculé sur le score avec bonus', () => {
    // terrain 4-1, grille +5 pour la féminine : 4-6, l'open perd de 2 essais
    const r = computeMatch(FERIA_RULES, match(4, 1, { home: 'OPEN_M', away: 'OPEN_F' }));
    expect(r?.home.bonusDefensive).toBe(1);
    expect(r?.away.bonusOffensive).toBe(0);
  });

  it('bonus offensif calculé sur le score avec bonus', () => {
    // terrain 0-0, grille +5 : la féminine gagne 5-0, écart de 5
    const r = computeMatch(FERIA_RULES, match(0, 0, { home: 'OPEN_M', away: 'OPEN_F' }));
    expect(r?.away.bonusOffensive).toBe(1);
    expect(r?.winner).toBe('away');
  });

  it('même catégorie : aucun essai ajouté', () => {
    const r = computeMatch(FERIA_RULES, match(2, 2, { home: 'MIXTE', away: 'MIXTE' }));
    expect([r?.home.handicap, r?.away.handicap]).toEqual([0, 0]);
    expect(r?.winner).toBeNull();
  });

  it('exige les catégories', () => {
    expect(() => computeMatch(FERIA_RULES, match(1, 0))).toThrow(/catégorie/);
  });

  it('un forfait ne dépend pas des catégories', () => {
    const r = computeMatch(FERIA_RULES, match(undefined, undefined, { forfeit: 'away' }));
    expect(r?.home.matchPoints).toBe(5);
  });
});
