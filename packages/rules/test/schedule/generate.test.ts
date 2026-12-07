import { describe, expect, it } from 'vitest';
import { assignReferees, generateFeria16, validateProgram, maxMatchesPerTeam, slotCount, recommendHalfMinutes } from '../../src/index.js';

describe('générateur féria 16', () => {
  const p = generateFeria16();

  it('40 matchs en 10 créneaux sur 4 terrains, sans erreur', () => {
    expect(p.matches).toHaveLength(40);
    expect(slotCount(p)).toBe(10);
    expect(validateProgram(p).filter((i) => i.severity === 'error')).toEqual([]);
  });

  it('arbitres qui viennent de jouer : le minimum possible', () => {
    const warnings = validateProgram(p).filter((i) => i.code === 'REFEREE_JUST_PLAYED');
    // Poules de 4 sur un terrain : les équipes libres aux créneaux 1, 3 et 5 viennent toutes de jouer, comme
    // au passage demi-finales/finales du classement : inévitable sans faire jouer des équipes deux matchs de suite.
    expect(warnings.map((w) => w.matchId).every((id) => /^M(2|4|6|8|9)T/.test(id!))).toBe(true);
    expect(warnings.length).toBeLessThanOrEqual(20);
  });

  it('chaque terrain joue à chaque créneau', () => {
    for (let s = 0; s < 10; s++) {
      expect(p.matches.filter((m) => m.slot === s).map((m) => m.field).sort()).toEqual([1, 2, 3, 4]);
    }
  });

  it('une équipe joue au plus 5 matchs (3 de poule + 2 de classement)', () => {
    for (const v of maxMatchesPerTeam(p).values()) expect(v).toBe(5);
  });

  it('tient en 10 créneaux de 15 minutes avec des mi-temps de 6 minutes (limite des 60 minutes)', () => {
    expect(validateProgram(p, { halfMinutes: 6, transitionMinutes: 3, windowMinutes: 150 }).filter((i) => i.severity === 'error')).toEqual([]);
    expect(recommendHalfMinutes(p, { transitionMinutes: 3, windowMinutes: 150 })).toBe(6);
    expect(validateProgram(p, { halfMinutes: 7, transitionMinutes: 3, windowMinutes: 150 }).map((i) => i.code)).toContain('PLAY_TIME_EXCEEDED');
  });

  it('arbitrages de poule répartis : 1 ou 2 par équipe', () => {
    const counts = new Map<string, number>();
    for (const m of p.matches) if (m.stage === 'pool' && m.referee.kind === 'pos') {
      const k = `${m.referee.pool}.${m.referee.n}`;
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    expect(counts.size).toBe(16);
    for (const v of counts.values()) expect([1, 2]).toContain(v);
  });

  it('est déterministe', () => {
    expect(generateFeria16()).toEqual(p);
  });
});

describe('assignReferees', () => {
  it('respecte les équipes qui jouent et répartit', () => {
    const playing = new Set(['a', 'b']);
    const r = assignReferees([
      { slot: 0, playing, candidates: ['a', 'c', 'd'] },
      { slot: 0, playing, candidates: ['a', 'c', 'd'] },
      { slot: 1, playing: new Set(['c']), candidates: ['c', 'd'] },
    ]);
    expect(r).not.toBeNull();
    expect(new Set([r![0], r![1]])).toEqual(new Set(['c', 'd']));
    expect(r![2]).toBe('d');
  });
  it('retourne null quand personne ne peut arbitrer', () => {
    expect(assignReferees([{ slot: 0, playing: new Set(['a']), candidates: ['a'] }])).toBeNull();
  });
});

describe('assignReferees : éviter les équipes qui viennent de jouer', () => {
  it('choisit une équipe reposée quand elle existe', () => {
    const r = assignReferees([{ slot: 1, playing: new Set(['a', 'b']), candidates: ['c', 'd'], justPlayed: new Set(['c']) }]);
    expect(r).toEqual(['d']);
  });
  it('accepte une équipe qui vient de jouer si aucune autre n\'est libre', () => {
    const r = assignReferees([{ slot: 1, playing: new Set(['a', 'b']), candidates: ['c'], justPlayed: new Set(['c']) }]);
    expect(r).toEqual(['c']);
  });
  it('préfère répartir sur les équipes reposées même si une équipe arbitre deux fois', () => {
    const r = assignReferees([
      { slot: 1, playing: new Set(['a']), candidates: ['c', 'd'], justPlayed: new Set(['c']) },
      { slot: 2, playing: new Set(['a']), candidates: ['c', 'd'], justPlayed: new Set(['c']) },
    ]);
    expect(r).toEqual(['d', 'd']);
  });
});
