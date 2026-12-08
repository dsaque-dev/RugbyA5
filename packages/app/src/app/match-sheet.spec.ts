import { describe, expect, it } from 'vitest';
import {
  ageStatus, birthFromLicence, cleanPlayers, emptyCoach, isLicence, licenceLooksWrong, isPassRugby, passRugbyDeadline, sexFromLicence, sheetWarnings,
  type SheetData, type SheetPlayer,
} from './match-sheet';

const p = (last: string, licence: string, extra: Partial<SheetPlayer> = {}): SheetPlayer => ({ last_name: last, first_name: 'Prénom', licence, ...extra });
/** Licence AAAAMMS + 6 chiffres : 199001 (janvier 1990), sexe 2 = femme, 1 = homme. */
const F = (n: string) => `1990012${n.padStart(6, '0')}`;
const M = (n: string) => `1990011${n.padStart(6, '0')}`;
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

  it('le 7e chiffre donne le sexe (AAAAMMS + 6 chiffres), sauf Pass Rugby1', () => {
    expect(sexFromLicence('1990012123456')).toBe('F');
    expect(sexFromLicence('1990011123456')).toBe('M');
    // licences réelles de la feuille de la ligue : Habay (nov. 1998), Smela (oct. 2001) : le premier chiffre est l'année, pas le sexe
    expect(sexFromLicence('1998111771181')).toBe('M');
    expect(sexFromLicence('2001101692236')).toBe('M');
    expect(sexFromLicence('1990019123456')).toBeUndefined();
    expect(sexFromLicence('PASS RUGBY1')).toBeUndefined();
  });

  it("lit l'année et le mois de naissance", () => {
    expect(birthFromLicence('1998111771181')).toEqual({ year: 1998, month: 11 });
    expect(birthFromLicence('2001101692236')).toEqual({ year: 2001, month: 10 });
    expect(birthFromLicence('PASS RUGBY1')).toBeUndefined();
  });

  it('repère un mois ou un sexe incohérent', () => {
    expect(licenceLooksWrong('1998111771181')).toBe(false);
    expect(licenceLooksWrong('1998131771181')).toBe(true); // mois 13
    expect(licenceLooksWrong('1998119771181')).toBe(true); // sexe 9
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

  it('âge : mineur non coché, majeur coché mineur, et mois des 18 ans sans alerte', () => {
    // tournoi le 21/11/2026 : né en novembre 2008 = 18 ans ce mois-ci (incertain) ; avant : majeur ; après : mineur
    expect(ageStatus('2008121123456', '2026-11-21')).toBe('minor');
    expect(ageStatus('2008101123456', '2026-11-21')).toBe('adult');
    expect(ageStatus('2008111123456', '2026-11-21')).toBeUndefined();
    expect(ageStatus('PASS RUGBY1', '2026-11-21')).toBeUndefined();
    const young = ok({ players: [p('A', '2009051123456', { captain: true }), ...ok().players.slice(1)] });
    expect(sheetWarnings('OPEN_M', young, '2026-11-21').join(' ')).toContain('est mineur(e) (né(e) en 05/2009)');
    const wrong = ok({ players: [{ ...ok().players[0]!, minor: true }, ...ok().players.slice(1)] });
    expect(sheetWarnings('MIXTE', wrong, '2026-11-21').join(' ')).toContain('majeur(e) à la date du tournoi');
    expect(sheetWarnings('MIXTE', wrong).join(' ')).not.toContain('majeur(e)');
  });
});
