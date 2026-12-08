import { describe, expect, it } from 'vitest';
import { composePools, clubConflicts, refereeClubConflicts, seededRandom, seedOrder, findTemplate, checkAssignment } from '../../src/index.js';

const ranked = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `t${i + 1}`, regionalRank: i + 1 }));

describe('composition des poules', () => {
  it('8 équipes classées : serpentin A, B, B, A, A, B, B, A', () => {
    const a = composePools(findTemplate('open-8-1t')!.program, ranked(8), seededRandom(1));
    expect(a).toEqual({
      'A.1': 't1', 'B.1': 't2', 'B.2': 't3', 'A.2': 't4', 'A.3': 't5', 'B.3': 't6', 'B.4': 't7', 'A.4': 't8',
    });
  });

  it("le classement prime sur l'ordre de saisie", () => {
    const teams = [{ id: 'z', regionalRank: 2 }, { id: 'y', regionalRank: 1 }, { id: 'x', regionalRank: 3 }, { id: 'w', regionalRank: 4 }];
    const a = composePools(findTemplate('open-6')!.program, [...teams, { id: 'v', regionalRank: 5 }, { id: 'u', regionalRank: 6 }], seededRandom(1));
    expect(a['A.1']).toBe('y');
    expect(a['B.1']).toBe('z');
  });

  it('7 équipes : poule de 4 puis poule de 3, sans dépasser la taille des poules', () => {
    const p = findTemplate('open-7-1t')!.program;
    const a = composePools(p, ranked(7), seededRandom(1));
    expect(checkAssignment(p, a)).toEqual([]);
    expect(a['A.4']).toBe('t7');
  });

  it('9 équipes : poule de 5 puis poule de 4', () => {
    const p = findTemplate('open-9')!.program;
    const a = composePools(p, ranked(9), seededRandom(1));
    expect(checkAssignment(p, a)).toEqual([]);
    expect(a['A.5']).toBe('t9');
  });

  it('poule unique : ordre du classement', () => {
    const a = composePools(findTemplate('open-5')!.program, ranked(5), seededRandom(1));
    expect(Object.values(a)).toEqual(['t1', 't2', 't3', 't4', 't5']);
  });

  it('premier open sans classement : tirage reproductible avec la même graine, différent avec une autre', () => {
    const teams = Array.from({ length: 8 }, (_, i) => ({ id: `t${i + 1}` }));
    const p = findTemplate('open-8-1t')!.program;
    const one = composePools(p, teams, seededRandom(42));
    expect(composePools(p, teams, seededRandom(42))).toEqual(one);
    expect(composePools(p, teams, seededRandom(43))).not.toEqual(one);
    expect(checkAssignment(p, one)).toEqual([]);
  });

  it('équipes classées avant les équipes sans classement', () => {
    const teams = [{ id: 'new1' }, { id: 'old', regionalRank: 9 }, { id: 'new2' }];
    expect(seedOrder(teams, seededRandom(5))[0]).toBe('old');
  });

  it('refuse un mauvais nombre d\'équipes ou un doublon', () => {
    const p = findTemplate('open-4')!.program;
    expect(() => composePools(p, ranked(5), seededRandom(1))).toThrow(RangeError);
    expect(() => composePools(p, [...ranked(3), { id: 't1' }], seededRandom(1))).toThrow(RangeError);
  });

  describe('arbitres du même club', () => {
    for (const [key, n] of [['open-8-1t', 8], ['open-10', 10]] as const) {
      it(`${key} : une équipe n'arbitre jamais un match d'une équipe de son club`, () => {
        const program = findTemplate(key)!.program;
        for (const pair of [[1, 2], [1, 3], [2, 5], [3, 4]]) {
          const teams = ranked(n).map((t, i) => ({ ...t, club: pair.includes(i + 1) ? 'RCP' : t.id }));
          const a = composePools(program, teams, seededRandom(7));
          expect(refereeClubConflicts(program, a, teams), `${key} ${pair}`).toEqual([]);
          expect(clubConflicts(program, a, teams)).toEqual([]);
        }
      });
    }

    it("open-6 : deux équipes du même club ne peuvent pas toujours être évitées (1 arbitrage au minimum), mais jamais plus", () => {
      const program = findTemplate('open-6')!.program;
      const teams = ranked(6).map((t, i) => ({ ...t, club: i < 2 ? 'RCP' : t.id }));
      const a = composePools(program, teams, seededRandom(7));
      expect(refereeClubConflicts(program, a, teams).length).toBeLessThanOrEqual(1);
      expect(clubConflicts(program, a, teams)).toEqual([]);
    });

    it('signale un arbitre du même club quand le tirage ne peut pas l\'éviter', () => {
      const program = findTemplate('open-4')!.program;
      const teams = ranked(4).map((t) => ({ ...t, club: t.id === 't1' || t.id === 't2' ? 'X' : t.id }));
      const a = composePools(program, teams, seededRandom(1));
      expect(refereeClubConflicts(program, a, teams).length).toBeGreaterThan(0);
    });
  });

  describe('séparation des clubs', () => {
    const p = findTemplate('open-8-1t')!.program;
    it('deux équipes du même club en tête de série sont séparées avec le moins de changements', () => {
      const teams = ranked(8).map((t) => ({ ...t, club: t.id === 't1' || t.id === 't4' ? 'PUC' : t.id }));
      const sans = composePools(p, ranked(8), seededRandom(1));
      expect(sans['A.1']).toBe('t1');
      expect(sans['A.2']).toBe('t4');
      const a = composePools(p, teams, seededRandom(1));
      expect(clubConflicts(p, a, teams)).toEqual([]);
      expect(checkAssignment(p, a)).toEqual([]);
      expect(a['A.1']).toBe('t1');
      expect(a['B.1']).toBe('t2');
    });

    it('quatre équipes du même club : deux par poule, aucun conflit évitable ignoré', () => {
      const teams = ranked(8).map((t) => ({ ...t, club: ['t1', 't2', 't3', 't4'].includes(t.id) ? 'X' : t.id }));
      const a = composePools(p, teams, seededRandom(1));
      expect(clubConflicts(p, a, teams)).toHaveLength(2);
    });

    it('trois équipes du même club pour deux poules : une seule paire en conflit', () => {
      const teams = ranked(6).map((t) => ({ ...t, club: ['t1', 't2', 't3'].includes(t.id) ? 'X' : t.id }));
      const six = findTemplate('open-6')!.program;
      const a = composePools(six, teams, seededRandom(1));
      expect(clubConflicts(six, a, teams)).toHaveLength(1);
    });

    it('sans club : même résultat que le serpentin simple', () => {
      expect(composePools(p, ranked(8), seededRandom(1))).toEqual(composePools(p, ranked(8).map((t) => ({ ...t, club: undefined })) as never, seededRandom(1)));
    });
  });
});
