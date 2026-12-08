import { describe, expect, it } from 'vitest';
import { lowerFirst } from './tournament-view';

describe('résumé public des signatures', () => {
  it('ne met en minuscule que la première lettre : les noms d\'équipe gardent leurs majuscules', () => {
    expect(lowerFirst('Capitaine Les Tuches')).toBe('capitaine Les Tuches');
    expect(lowerFirst('Arbitre')).toBe('arbitre');
  });
});
