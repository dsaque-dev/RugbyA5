import { describe, expect, it } from 'vitest';
import { computeMatch, computeStandings, FERIA_RULES, OPEN_RULES, type MatchResult, type RuleSet } from '../src/index.js';

function game(rules: RuleSet, h: string, hs: number, a: string, as: number, cats?: [string, string]): MatchResult {
  const r = computeMatch(rules, {
    home: { teamId: h, score: hs, ...(cats ? { category: cats[0] as never } : {}) },
    away: { teamId: a, score: as, ...(cats ? { category: cats[1] as never } : {}) },
  });
  if (!r) throw new Error('match non joué');
  return r;
}

describe('classement de poule', () => {
  // Poule de 4, calculée à la main :
  // A 5-1 B (A 4+1, B 0) · C 2-2 D (2/2) · A 3-2 C (A 4, C 0+1) · B 1-0 D (B 4, D 0+1)
  // A 1-1 D (2/2) · B 3-3 C (2/2)
  const results = [
    game(OPEN_RULES, 'A', 5, 'B', 1),
    game(OPEN_RULES, 'C', 2, 'D', 2),
    game(OPEN_RULES, 'A', 3, 'C', 2),
    game(OPEN_RULES, 'B', 1, 'D', 0),
    game(OPEN_RULES, 'A', 1, 'D', 1),
    game(OPEN_RULES, 'B', 3, 'C', 3),
  ];
  const table = computeStandings(['A', 'B', 'C', 'D'], results);
  const row = (id: string) => table.find((r) => r.teamId === id)!;

  it('cumule points, bonus et essais', () => {
    expect(row('A')).toMatchObject({ played: 3, wins: 2, draws: 1, losses: 0, points: 11, bonusOffensive: 1, triesFor: 9, triesAgainst: 4, triesDiff: 5 });
    expect(row('B')).toMatchObject({ points: 6, triesFor: 5, triesAgainst: 8, triesDiff: -3 });
    expect(row('C')).toMatchObject({ points: 5, bonusDefensive: 1, triesFor: 7, triesAgainst: 8, triesDiff: -1 });
    expect(row('D')).toMatchObject({ points: 5, bonusDefensive: 1, triesFor: 3, triesAgainst: 4, triesDiff: -1 });
  });

  it('départage C et D (5 points, différence -1) par le nombre d’essais marqués', () => {
    expect(table.map((r) => r.teamId)).toEqual(['A', 'B', 'C', 'D']);
    expect(table.map((r) => r.rank)).toEqual([1, 2, 3, 4]);
    expect(table.every((r) => !r.tied)).toBe(true);
  });

  it('départage par la différence d’essais avant le nombre d’essais', () => {
    // T1 bat T2 1-0, T2 bat T3 3-0, T3 bat T1 1-0 : T1 et T2 ont 5 points
    const t = computeStandings(['T1', 'T2', 'T3'], [
      game(OPEN_RULES, 'T1', 1, 'T2', 0),
      game(OPEN_RULES, 'T2', 3, 'T3', 0),
      game(OPEN_RULES, 'T3', 1, 'T1', 0),
    ]);
    expect(t.map((r) => [r.teamId, r.points, r.triesDiff])).toEqual([['T2', 5, 2], ['T1', 5, 0], ['T3', 4, -2]]);
  });

  it('une différence négative proche de 0 passe devant une plus négative', () => {
    // E et F : 2 points chacun (un nul), mais E a une différence de -1 et F de -3
    const t = computeStandings(['E', 'F', 'G', 'H'], [
      game(OPEN_RULES, 'E', 1, 'F', 1),
      game(OPEN_RULES, 'G', 2, 'E', 1),
      game(OPEN_RULES, 'H', 4, 'F', 1),
    ]);
    // E : 2 + 0 + 1 (bonus déf.) = 3 pts, diff -1 ; F : 2 + 0 = 2 pts, diff -3
    expect(t.map((r) => r.teamId).slice(-2)).toEqual(['E', 'F']);
  });

  it('signale une égalité parfaite sans l’arbitrer', () => {
    const t = computeStandings(['X', 'Y'], [game(OPEN_RULES, 'X', 2, 'Y', 2)]);
    expect(t.map((r) => r.rank)).toEqual([1, 1]);
    expect(t.every((r) => r.tied)).toBe(true);
  });

  it('inclut les équipes sans match et refuse une équipe inconnue', () => {
    const t = computeStandings(['A', 'B', 'Z'], [game(OPEN_RULES, 'A', 1, 'B', 0)]);
    expect(t.find((r) => r.teamId === 'Z')).toMatchObject({ played: 0, points: 0 });
    expect(() => computeStandings(['A'], [game(OPEN_RULES, 'A', 1, 'B', 0)])).toThrow(/inconnue/);
  });

  it('compte un forfait sans essai ni bonus', () => {
    const forfeit = computeMatch(OPEN_RULES, { home: { teamId: 'A' }, away: { teamId: 'B' }, forfeit: 'away' });
    const t = computeStandings(['A', 'B'], forfeit ? [forfeit] : []);
    expect(t[0]).toMatchObject({ teamId: 'A', points: 5, triesFor: 0, triesDiff: 0 });
    expect(t[1]).toMatchObject({ teamId: 'B', points: 0, losses: 1 });
  });
});

describe('classement feria', () => {
  it('classe sur les scores avec bonus de grille', () => {
    // Open M bat Fém 3-1 sur le terrain, mais 3-6 avec la grille : la féminine gagne
    const r = game(FERIA_RULES, 'OPEN', 3, 'FEM', 1, ['OPEN_M', 'OPEN_F']);
    const t = computeStandings(['OPEN', 'FEM'], [r]);
    expect(t.map((x) => x.teamId)).toEqual(['FEM', 'OPEN']);
    expect(t[0]).toMatchObject({ points: 4, triesFor: 6, triesDiff: 3 });
  });
});
