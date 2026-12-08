import { describe, expect, it } from 'vitest';
import { FORMAT_TEMPLATES, findTemplate, validateProgram, maxMatchesPerTeam, positions, checkAssignment, recommendHalfMinutes, slotCount } from '../../src/index.js';
import type { Program, TeamRef } from '../../src/index.js';

/** Nombre d'arbitrages par place de poule (arbitres "any" ignorés). */
function refereeCounts(p: Program): Record<string, number> {
  const out: Record<string, number> = {};
  for (const m of p.matches) {
    const r: TeamRef = m.referee;
    if (r.kind === 'pos') out[`${r.pool}.${r.n}`] = (out[`${r.pool}.${r.n}`] ?? 0) + 1;
  }
  return out;
}

describe('modèles de format de la ligue', () => {
  it.each(FORMAT_TEMPLATES.map((t) => [t.key, t] as const))('%s : aucune erreur de programme', (_k, t) => {
    expect(validateProgram(t.program)).toEqual([]);
    expect(positions(t.program)).toHaveLength(t.teams);
  });

  it.each(FORMAT_TEMPLATES.map((t) => [t.key, t] as const))('%s : tient à 6 minutes la mi-temps (60 min max par équipe)', (_k, t) => {
    const issues = validateProgram(t.program, { halfMinutes: 6, transitionMinutes: 3, maxPlayMinutes: 60 });
    expect(issues.filter((i) => i.code === 'PLAY_TIME_EXCEEDED')).toEqual([]);
  });

  it('8 équipes sur 2 terrains : arbitrages de la feuille de la ligue (x1, x2, x2, x1 par poule) et classement haute / basse', () => {
    const t = FORMAT_TEMPLATES.find((x) => x.key === 'open-8-2t')!;
    const refs = (pool: string) =>
      [1, 2, 3, 4].map((n) => t.program.matches.filter((m) => m.stage === 'pool' && m.referee.kind === 'pos' && m.referee.pool === pool && m.referee.n === n).length);
    expect(refs('A')).toEqual([1, 2, 2, 1]);
    expect(refs('B')).toEqual([1, 2, 2, 1]);
    const ids = t.program.matches.filter((m) => m.stage === 'placement').map((m) => m.id);
    expect(ids).toEqual(['M7T1', 'M7T2', 'M8T1', 'M8T2', 'M9T1', 'M9T2', 'M10T1', 'M10T2']);
    expect(validateProgram(t.program).filter((i) => i.severity === 'error')).toEqual([]);
  });

  it('nombre de matchs par format', () => {
    const counts = Object.fromEntries(FORMAT_TEMPLATES.map((t) => [t.key, t.program.matches.length]));
    expect(counts).toEqual({
      'open-3': 6, 'open-4': 8, 'open-5': 10, 'open-6': 9, 'open-7-1t': 12, 'open-7-2t': 12,
      'open-8-1t': 16, 'open-8-2t': 20, 'open-9': 20, 'open-10': 25, 'feria-12': 24,
    });
  });

  it('4 équipes : quotas d\'arbitrage x1, x1, x2, x2 comme dans la feuille de la ligue', () => {
    expect(refereeCounts(findTemplate('open-4')!.program)).toEqual({ 'A.1': 1, 'A.2': 1, 'A.3': 2, 'A.4': 2 });
  });

  it('8 équipes : quotas x2, x2, x1, x1 dans chaque poule', () => {
    expect(refereeCounts(findTemplate('open-8-1t')!.program)).toEqual({
      'A.1': 2, 'A.2': 2, 'A.3': 1, 'A.4': 1, 'B.1': 2, 'B.2': 2, 'B.3': 1, 'B.4': 1,
    });
  });

  it('7 équipes sur 2 terrains : quotas 0, 1, 1, 1 pour la poule de 4 et 2 pour la poule de 3', () => {
    expect(refereeCounts(findTemplate('open-7-2t')!.program)).toEqual({
      'A.2': 1, 'A.3': 1, 'A.4': 1, 'B.1': 2, 'B.2': 2, 'B.3': 2,
    });
  });

  it('5 équipes : chaque équipe arbitre 2 fois', () => {
    expect(Object.values(refereeCounts(findTemplate('open-5')!.program))).toEqual([2, 2, 2, 2, 2]);
  });

  it('féria 12 : numérotation M1 à M12 par terrain et matchs croisés', () => {
    const p = findTemplate('feria-12')!.program;
    const ids = p.matches.filter((m) => m.field === 1).map((m) => m.id);
    expect(ids).toEqual(['M1T1', 'M2T1', 'M3T1', 'M4T1', 'M5T1', 'M6T1', 'M7T1', 'M8T1', 'M9T1', 'M10T1', 'M11T1', 'M12T1']);
    const m10 = p.matches.find((m) => m.id === 'M10T2')!;
    expect(m10.home).toEqual({ kind: 'loser', match: 'M7T1' });
    expect(m10.referee).toEqual({ kind: 'winner', match: 'M9T2' });
  });

  it('temps de jeu maximal : 4 matchs en féria 12 et en open 4, 5 pour la poule de 5 à 9 équipes', () => {
    expect(maxMatchesPerTeam(findTemplate('feria-12')!.program).get('P1')).toBe(4);
    expect(maxMatchesPerTeam(findTemplate('open-9')!.program).get('A')).toBe(5);
    expect(maxMatchesPerTeam(findTemplate('open-4')!.program).get('A')).toBe(4);
  });
});

describe('durée recommandée', () => {
  const window = 210;
  it('4 équipes : 7 minutes', () => {
    expect(recommendHalfMinutes(findTemplate('open-4')!.program, { transitionMinutes: 2, windowMinutes: window })).toBe(7);
  });
  it('8 équipes sur 1 terrain : 5 minutes', () => {
    expect(recommendHalfMinutes(findTemplate('open-8-1t')!.program, { transitionMinutes: 2, windowMinutes: window })).toBe(5);
  });
  it('aucune durée ne convient si la plage est trop courte', () => {
    expect(recommendHalfMinutes(findTemplate('open-8-1t')!.program, { transitionMinutes: 2, windowMinutes: 100 })).toBeNull();
  });
});

describe('validateur', () => {
  const base = () => structuredClone(findTemplate('open-5')!.program);

  it('arbitre qui joue dans le créneau', () => {
    const p = base();
    p.matches[0]!.referee = { kind: 'pos', pool: 'A', n: 1 };
    expect(validateProgram(p).map((i) => i.code)).toContain('REFEREE_PLAYING');
  });

  it('équipe sur deux terrains dans le même créneau', () => {
    const p = structuredClone(findTemplate('open-10')!.program);
    p.matches.find((m) => m.id === 'M1T2')!.home = { kind: 'pos', pool: 'A', n: 1 };
    expect(validateProgram(p).map((i) => i.code)).toContain('TEAM_DOUBLE_BOOKED');
  });

  it('paire de poule manquante', () => {
    const p = base();
    p.matches.pop();
    const issues = validateProgram(p);
    expect(issues.some((i) => i.code === 'POOL_PAIR_COUNT')).toBe(true);
  });

  it('classement utilisé avant la fin de la poule', () => {
    const p = structuredClone(findTemplate('open-4')!.program);
    p.matches.find((m) => m.stage === 'placement')!.slot = 0;
    expect(validateProgram(p).map((i) => i.code)).toContain('RANK_BEFORE_POOL_END');
  });

  it('référence à un match futur ou inconnu', () => {
    const p = structuredClone(findTemplate('feria-12')!.program);
    p.matches.find((m) => m.id === 'M10T1')!.home = { kind: 'winner', match: 'M12T1' };
    p.matches.find((m) => m.id === 'M10T2')!.home = { kind: 'winner', match: 'M99T1' };
    const codes = validateProgram(p).map((i) => i.code);
    expect(codes).toContain('FORWARD_REF');
    expect(codes).toContain('UNKNOWN_MATCH_REF');
  });

  it('temps de jeu dépassé et plage horaire dépassée', () => {
    const p = findTemplate('open-9')!.program;
    const issues = validateProgram(p, { halfMinutes: 7, transitionMinutes: 2, windowMinutes: 150 });
    const codes = issues.map((i) => i.code);
    expect(codes).toContain('PLAY_TIME_EXCEEDED');
    expect(codes).toContain('WINDOW_EXCEEDED');
    expect(slotCount(p)).toBe(12);
  });
});

describe('affectation des équipes', () => {
  it('détecte place manquante, inconnue et équipe en double', () => {
    const p = findTemplate('open-4')!.program;
    const problems = checkAssignment(p, { 'A.1': 'x', 'A.2': 'x', 'A.3': 'z', 'Z.9': 'q' });
    expect(problems).toEqual(expect.arrayContaining(['Place A.4 sans équipe', 'Place inconnue : Z.9', 'Équipe x affectée deux fois']));
  });
  it('affectation complète : aucun problème', () => {
    const p = findTemplate('open-4')!.program;
    expect(checkAssignment(p, { 'A.1': 'a', 'A.2': 'b', 'A.3': 'c', 'A.4': 'd' })).toEqual([]);
  });
});
