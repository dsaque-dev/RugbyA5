import { describe, expect, it } from 'vitest';
import { cleanSheet } from './match-sheet';
import { contentHash, isSignatureValid, missingSignatures, sheetSignatureState, simplifyStrokes, strokesToPath } from './signature';

describe('signature dessinée', () => {
  it('arrondit les points et retire les répétitions', () => {
    expect(simplifyStrokes([[[1.2, 2.4], [1.4, 2.2], [3.6, 4]], []])).toEqual([[[1, 2], [4, 4]]]);
  });

  it('refuse une signature vide ou réduite à un point', () => {
    expect(isSignatureValid({ strokes: [], width: 300, height: 120 })).toBe(false);
    expect(isSignatureValid({ strokes: [[[5, 5]]], width: 300, height: 120 })).toBe(false);
    expect(isSignatureValid({ strokes: [[[1, 1], [5, 9], [10, 3], [20, 8], [30, 2]]], width: 300, height: 120 })).toBe(true);
    expect(isSignatureValid({ strokes: [[[1, 1], [5, 9], [10, 3], [20, 8], [30, 2]]], width: 0, height: 120 })).toBe(false);
  });

  it('chemin SVG : une ligne par tracé, un point isolé reste visible', () => {
    expect(strokesToPath([[[1, 2], [3, 4], [5, 6]], [[9, 9]]])).toBe('M1 2L3 4L5 6M9 9l0.1 0.1');
  });

  it('l\'empreinte change quand le contenu change, pas quand il est identique', () => {
    expect(contentHash({ a: 1, b: [1, 2] })).toBe(contentHash({ a: 1, b: [1, 2] }));
    expect(contentHash({ a: 1, b: [1, 2] })).not.toBe(contentHash({ a: 1, b: [1, 3] }));
    expect(contentHash('x')).toMatch(/^[0-9a-f]{8}$/);
  });

  it('l\'empreinte d\'une feuille ne dépend ni de l\'ordre des champs ni des lignes vides (relecture depuis la base)', () => {
    const a = cleanSheet({
      players: [{ last_name: 'A', first_name: 'B', licence: '1998111771181', captain: true }, { last_name: '', first_name: '', licence: '' }],
      referees: [{ last_name: 'R', first_name: 'S', licence: 'PASS RUGBY1', trained: true }],
      coach: { last_name: 'C', first_name: 'D', licence: '1976061960513', qualification: 'D' },
    });
    const fromDb = cleanSheet(JSON.parse(JSON.stringify({
      players: [{ captain: true, licence: ' 1998111771181 ', first_name: 'B', last_name: 'A' }],
      referees: [{ trained: true, licence: 'pass rugby1', first_name: 'S', last_name: 'R' }, { last_name: '', first_name: '', licence: '' }],
      coach: { qualification: 'D', licence: '1976061960513', first_name: 'D', last_name: 'C' },
    })));
    expect(contentHash(fromDb)).toBe(contentHash(a));
    expect(contentHash(cleanSheet({ ...a, coach: { ...a.coach, first_name: 'X' } }))).not.toBe(contentHash(a));
  });
});

describe("état de la signature d'une feuille", () => {
  const base = { players: [{ last_name: 'DUPONT', first_name: 'Jean', licence: '1995031123456', minor: false, captain: true }], referees: [], coach: { last_name: '', first_name: '', licence: '', qualified: '' } } as never as Parameters<typeof sheetSignatureState>[0];
  const sig = (hash: string) => ({ strokes: [], width: 1, height: 1, signed_at: '2026-12-08T10:00:00Z', content_hash: hash });
  it('absente, à jour, puis caduque quand la feuille change', () => {
    expect(sheetSignatureState({ ...base, signature: null })).toBe('none');
    const valid = { ...base, signature: sig(contentHash(cleanSheet(base))) };
    expect(sheetSignatureState(valid)).toBe('valid');
    expect(sheetSignatureState({ ...valid, players: [...base.players, { ...base.players[0]!, last_name: 'MARTIN' }] })).toBe('outdated');
  });
});

describe('signatures du match', () => {
  it("il faut les deux capitaines et au moins un arbitre", () => {
    expect(missingSignatures({})).toEqual(['home', 'away', 'referee']);
    expect(missingSignatures({ home: 'valid', away: 'valid', referee2: 'valid' })).toEqual([]);
    expect(missingSignatures({ home: 'valid', away: 'valid', referee: 'valid' })).toEqual([]);
    expect(missingSignatures({ home: 'valid', away: 'valid' })).toEqual(['referee']);
  });
  it("une signature caduque ne compte pas", () => {
    expect(missingSignatures({ home: 'outdated', away: 'valid', referee: 'outdated', referee2: 'valid' })).toEqual(['home']);
  });
});
