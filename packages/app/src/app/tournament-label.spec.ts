import { describe, expect, it } from 'vitest';
import { searchMatches } from './tournament-label';

describe('recherche de tournois', () => {
  const title = 'D5 · Open masculin Racing 92';
  it('retrouve le titre malgré la ponctuation, la casse et les accents', () => {
    expect(searchMatches(title, 'D5 open masculin')).toBe(true);
    expect(searchMatches(title, 'open MASCULIN d5')).toBe(true);
    expect(searchMatches('F3 · Féria', 'feria')).toBe(true);
  });
  it('tous les mots doivent correspondre ; une recherche vide garde tout', () => {
    expect(searchMatches(title, 'd5 féminin')).toBe(false);
    expect(searchMatches(title, '')).toBe(true);
    expect(searchMatches(title, '   ')).toBe(true);
  });
});
