import { describe, expect, it } from 'vitest';
import { FERIA_RULES, OPEN_RULES, resolvePlacementMatch, suddenDeathPlayersOnField } from '../src/index.js';
import { match } from './helpers.js';

describe('match de classement en open', () => {
  it('désigne le vainqueur sans mort subite', () => {
    const o = resolvePlacementMatch(OPEN_RULES, match(3, 2));
    expect(o).toMatchObject({ status: 'decided', winnerId: 'H', loserId: 'A', bySuddenDeath: false });
  });

  it('demande la mort subite en cas d’égalité', () => {
    expect(resolvePlacementMatch(OPEN_RULES, match(2, 2))?.status).toBe('needs_sudden_death');
  });

  it('le point de mort subite compte comme un essai de plus', () => {
    const o = resolvePlacementMatch(OPEN_RULES, match(2, 2), 'away');
    expect(o).toMatchObject({ status: 'decided', winnerId: 'A', loserId: 'H', bySuddenDeath: true });
    if (o?.status !== 'decided') throw new Error('attendu');
    expect([o.result.home.score, o.result.away.score]).toEqual([2, 3]);
  });

  it('ignore une mort subite déclarée quand le score départage déjà', () => {
    const o = resolvePlacementMatch(OPEN_RULES, match(3, 2), 'away');
    expect(o).toMatchObject({ winnerId: 'H', bySuddenDeath: false });
  });

  it('gère le forfait et le match non joué', () => {
    expect(resolvePlacementMatch(OPEN_RULES, match(undefined, undefined, { forfeit: 'home' }))).toMatchObject({ status: 'decided', winnerId: 'A' });
    expect(resolvePlacementMatch(OPEN_RULES, match(undefined, undefined))).toBeNull();
  });
});

describe('match de classement en feria', () => {
  it('égalité : les deux équipes à la même place, pas de mort subite', () => {
    expect(resolvePlacementMatch(FERIA_RULES, match(2, 2, { home: 'MIXTE', away: 'MIXTE' }))?.status).toBe('shared_place');
  });

  it('l’égalité se mesure sur le score avec bonus', () => {
    // terrain 5-0, grille +5 pour la féminine : 5-5
    expect(resolvePlacementMatch(FERIA_RULES, match(5, 0, { home: 'OPEN_M', away: 'OPEN_F' }))?.status).toBe('shared_place');
    // terrain 3-1 : 3-6, la féminine gagne
    expect(resolvePlacementMatch(FERIA_RULES, match(3, 1, { home: 'OPEN_M', away: 'OPEN_F' }))).toMatchObject({ status: 'decided', winnerId: 'A' });
  });
});

describe('mort subite : joueurs sur le terrain', () => {
  it.each([
    [0, 4], [59, 4], [60, 3], [119, 3], [120, 2], [180, 1], [600, 1],
  ])('à %i s : %i joueurs', (s, n) => {
    expect(suddenDeathPlayersOnField(s)).toBe(n);
  });

  it('refuse un temps négatif', () => {
    expect(() => suddenDeathPlayersOnField(-1)).toThrow(RangeError);
  });
});
