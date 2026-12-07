import type { TeamId } from '../types.js';
import type { Assignment, Program } from './types.js';

export interface SeedTeam {
  id: TeamId;
  /** Rang au classement régional (1 = meilleur). Absent si l'équipe n'a pas de classement. */
  regionalRank?: number;
}

/** Générateur de nombres dans [0, 1[, injectable pour des tirages reproductibles. */
export type Random = () => number;

/** Générateur déterministe (mulberry32), pour tester et rejouer un tirage enregistré. */
export function seededRandom(seed: number): Random {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: readonly T[], random: Random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** Ordre des têtes de série : équipes classées par rang, puis équipes sans classement tirées au sort. */
export function seedOrder(teams: readonly SeedTeam[], random: Random): TeamId[] {
  const ranked = teams
    .filter((t) => t.regionalRank !== undefined)
    .sort((a, b) => a.regionalRank! - b.regionalRank! || a.id.localeCompare(b.id));
  const unranked = shuffle(teams.filter((t) => t.regionalRank === undefined), random);
  return [...ranked, ...unranked].map((t) => t.id);
}

/**
 * Répartit les équipes dans les poules du programme en serpentin (A, B, B, A, A, B…),
 * en sautant les poules déjà complètes. Dans une poule, la meilleure tête de série prend la place 1.
 * Sans classement du tout (premier open), le tirage au sort décide.
 */
export function composePools(program: Program, teams: readonly SeedTeam[], random: Random): Assignment {
  const expected = program.pools.reduce((n, p) => n + p.size, 0);
  if (teams.length !== expected) {
    throw new RangeError(`Le format attend ${expected} équipes, ${teams.length} fournies`);
  }
  if (new Set(teams.map((t) => t.id)).size !== teams.length) throw new RangeError('Équipe en double');

  const order = seedOrder(teams, random);
  const filled = program.pools.map(() => 0);
  const result: Record<string, TeamId> = {};
  const n = program.pools.length;
  let round = 0;
  let i = 0;
  while (i < order.length) {
    const indices = Array.from({ length: n }, (_, k) => k);
    if (round % 2 === 1) indices.reverse();
    for (const p of indices) {
      const pool = program.pools[p]!;
      if (i >= order.length) break;
      if (filled[p]! >= pool.size) continue;
      filled[p] = filled[p]! + 1;
      result[`${pool.id}.${filled[p]}`] = order[i++]!;
    }
    round++;
  }
  return result;
}
