import { describe, expect, it } from 'vitest';
import {
  cleanPlayers, emptyCoach, isLicence, isPassRugby, passRugbyDeadline, sexFromLicence, sheetWarnings,
  type SheetData, type SheetPlayer,
} from './match-sheet';

const p = (last: string, licence: string, extra: Partial<SheetPlayer> = {}): SheetPlayer => ({ last_name: last, first_name: 'Prénom', licence, ...extra });
const F = (n: string) => `2${n.padStart(12, '0')}`;
const M = (n: string) => `1${n.padStart(12, '0')}`;
const person = (last: string, licence = M('9')) => ({ last_name: last, first_name: 'Prénom', licence });
/** Feuille complète et correcte : 8 joueurs dont un capitaine, 2 arbitres, 1 entraîneur. */
function ok(over: Partial<SheetData> = {}): SheetData {
  return {
    players: [p('A', F('1'), { captain: true }), p('B', F('2')), ...['C', 'D', 'E', 'G', 'H', 'I'].map((n, i) => p(n, M(String(10 + i))))],
    referees: [person('A', F('1')), person('B', F('2'))],
    coach: { ...person('Coach'), qualification: 'D' },
    ...over,
  };
}

describe('feuille de match : licence', () => {
  it('13 chiffres (espaces ignorés) ou Pass Rugby1', () => {
    expect(isLicence('2 12345 67890 12')).toBe(true);
    expect(isLicence('212345678901')).toBe(false);
    expect(isLicence('21234567890AB')).toBe(false);
    expect(isLicence('PASS RUGBY1')).toBe(true);
    expect(isLicence('pass rugby1')).toBe(true);
    expect(isPassRugby('Pass Rugby 1')).toBe(true);
  });

  it('le premier chiffre donne le sexe, sauf Pass Rugby1', () => {
    expect(sexFromLicence('2123456789012')).toBe('F');
    expect(sexFromLicence('1123456789012')).toBe('M');
    expect(sexFromLicence('9123456789012')).toBeUndefined();
    expect(sexFromLicence('PASS RUGBY1')).toBeUndefined();
  });

  it('nettoie les lignes vides, les espaces et écrit le Pass Rugby1 de la même façon', () => {
    expect(cleanPlayers([p(' Dupont ', ' 2123 4567 89012 '), { last_name: '', first_name: ' ', licence: '' }, p('X', 'pass rugby1', { minor: true })])).toEqual([
      p('Dupont', '2123456789012'),
      p('X', 'PASS RUGBY1', { minor: true }),
    ]);
  });
});

describe('feuille de match : alertes', () => {
  it('une feuille complète et correcte n\'a aucune alerte', () => {
    expect(sheetWarnings('MIXTE', ok(), '2026-11-21')).toEqual([]);
  });

  it('11 joueurs au maximum et 2 mineurs au maximum', () => {
    const many = Array.from({ length: 12 }, (_, i) => p(`J${i}`, M(String(i + 20)), { captain: i === 0, minor: i < 3 }));
    const w = sheetWarnings('OPEN_M', ok({ players: many }));
    expect(w).toContain('11 joueurs au maximum, capitaine compris (12 saisis).');
    expect(w).toContain('2 mineurs au maximum (3 saisis).');
  });

  it('capitaine : un seul, et alerte s\'il n\'y en a pas', () => {
    expect(sheetWarnings('OPEN_M', ok({ players: [p('A', M('1')), p('B', M('2'))] }))).toContain('Aucun capitaine désigné.');
    expect(sheetWarnings('OPEN_M', ok({ players: [p('A', M('1'), { captain: true }), p('B', M('2'), { captain: true })] }))).toContain('Un seul capitaine par équipe.');
  });

  it('2 arbitres et 1 entraîneur obligatoires', () => {
    const w = sheetWarnings('OPEN_M', ok({ referees: [person('A')], coach: emptyCoach() }));
    expect(w).toContain('2 arbitres doivent être mentionnés (1 saisi).');
    expect(w).toContain('1 entraîneur doit être mentionné.');
  });

  it('mixte : au moins deux joueuses', () => {
    const one = ok({ players: [p('A', F('1'), { captain: true }), p('B', M('2'))] });
    expect(sheetWarnings('MIXTE', one).join(' ')).toContain('1 trouvée');
    expect(sheetWarnings('OPEN_M', one).join(' ')).not.toContain('Mixte');
  });

  it('open féminin : alerte sur une licence masculine', () => {
    expect(sheetWarnings('OPEN_F', ok({ players: [p('A', F('1'), { captain: true }), p('B', M('2'))] }))).toContain('Open féminin : Prénom B a une licence masculine.');
  });

  it('licence manquante, invalide ou en double', () => {
    const w = sheetWarnings('OPEN_M', ok({ players: [p('A', '', { captain: true }), p('B', '123'), p('C', M('5')), p('D', M('5'))] }));
    expect(w.some((x) => x.includes('licence manquante'))).toBe(true);
    expect(w.some((x) => x.includes('13 chiffres'))).toBe(true);
    expect(w.some((x) => x.includes('en double'))).toBe(true);
  });

  it('Pass Rugby1 : libre jusqu\'au 30 octobre, ensuite un seul par feuille et réservé aux joueurs', () => {
    const two = ok({ players: [p('A', 'PASS RUGBY1', { captain: true }), p('B', 'PASS RUGBY1'), p('C', M('3'))] });
    expect(sheetWarnings('OPEN_M', two, '2026-10-25')).toEqual([]);
    expect(sheetWarnings('OPEN_M', two, '2026-11-21')).toContain('Après le 30 octobre, un seul Pass Rugby1 par feuille (2 saisis).');
    const ref = ok({ referees: [{ ...person('A'), licence: 'PASS RUGBY1' }, person('B')] });
    expect(sheetWarnings('OPEN_M', ref, '2026-11-21')).toContain('Après le 30 octobre, le Pass Rugby1 est réservé aux joueurs et joueuses.');
  });

  it('la date limite du 30 octobre suit la saison', () => {
    expect(passRugbyDeadline('2026-11-21')).toBe('2026-10-30');
    expect(passRugbyDeadline('2027-03-14')).toBe('2026-10-30');
  });
});
