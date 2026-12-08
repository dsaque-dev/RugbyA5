import { describe, expect, it } from 'vitest';
import { cleanPlayers, isLicence, sexFromLicence, sheetWarnings, type SheetPlayer } from './match-sheet';

const p = (last: string, licence: string, first = 'Prénom'): SheetPlayer => ({ last_name: last, first_name: first, licence });
const F = (n: string) => `2${n.padStart(12, '0')}`;
const M = (n: string) => `1${n.padStart(12, '0')}`;

describe('feuille de match : licence', () => {
  it('13 chiffres, espaces ignorés', () => {
    expect(isLicence('2 12345 67890 12')).toBe(true);
    expect(isLicence('2123456789012')).toBe(true);
    expect(isLicence('212345678901')).toBe(false);
    expect(isLicence('21234567890AB')).toBe(false);
  });

  it('le premier chiffre donne le sexe', () => {
    expect(sexFromLicence('2123456789012')).toBe('F');
    expect(sexFromLicence('1123456789012')).toBe('M');
    expect(sexFromLicence('9123456789012')).toBeUndefined();
    expect(sexFromLicence('123')).toBeUndefined();
  });

  it('nettoie les lignes vides et les espaces', () => {
    expect(cleanPlayers([p(' Dupont ', ' 2123 4567 89012 '), { last_name: '', first_name: '', licence: '' }])).toEqual([p('Dupont', '2123456789012')]);
  });
});

describe('feuille de match : alertes', () => {
  it("mixte : au moins deux joueuses, sinon alerte qui dit combien et combien sont sans sexe connu", () => {
    expect(sheetWarnings('MIXTE', [p('A', F('1')), p('B', F('2')), p('C', M('3'))])).toEqual([]);
    expect(sheetWarnings('MIXTE', [p('A', F('1')), p('B', M('2'))])[0]).toContain('1 trouvée');
    expect(sheetWarnings('M35', [p('A', F('1')), p('B', 'xx')]).join(' ')).toContain('sans sexe connu');
  });

  it('open féminin : alerte sur une licence masculine', () => {
    expect(sheetWarnings('OPEN_F', [p('A', F('1')), p('B', M('2'), 'Paul')])).toEqual(['Open féminin : Paul B a une licence masculine.']);
  });

  it('open masculin : pas de contrôle de sexe', () => {
    expect(sheetWarnings('OPEN_M', [p('A', F('1')), p('B', M('2'))])).toEqual([]);
  });

  it('licence manquante, invalide ou en double', () => {
    const w = sheetWarnings('OPEN_M', [p('A', ''), p('B', '123'), p('C', M('5')), p('D', M('5'))]);
    expect(w.some((x) => x.includes('Licence manquante'))).toBe(true);
    expect(w.some((x) => x.includes('13 chiffres'))).toBe(true);
    expect(w.some((x) => x.includes('en double'))).toBe(true);
  });
});
