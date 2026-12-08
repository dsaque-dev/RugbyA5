import type { TeamId } from '../types.js';
import { formatRef } from './refs.js';
import type { Assignment, Program } from './types.js';

export interface SeedTeam {
  id: TeamId;
  /** Rang au classement régional (1 = meilleur). Absent si l'équipe n'a pas de classement. */
  regionalRank?: number;
  /** Club de l'équipe : deux équipes d'un même club sont séparées dans des poules différentes si possible. */
  club?: string;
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

const PAIR_WEIGHT = 1000;

/**
 * Nombre de conflits de club : paires du même club réunies dans une poule, plus matchs de poule arbitrés
 * par une équipe du même club que l'une des deux équipes qui jouent.
 */
function conflictsOf(program: Program, pools: readonly (readonly number[])[], clubOf: (seed: number) => string | undefined, positional = false): number {
  let n = refereeConflictCount(program, pools, clubOf, positional);
  let pairs = 0;
  for (const pool of pools) {
    const count = new Map<string, number>();
    for (const t of pool) {
      const c = clubOf(t);
      if (c !== undefined) count.set(c, (count.get(c) ?? 0) + 1);
    }
    for (const k of count.values()) pairs += (k * (k - 1)) / 2;
  }
  // Deux équipes d'un même club dans une poule comptent bien plus qu'un arbitrage du même club.
  return n + pairs * PAIR_WEIGHT;
}

/** Matchs de poule dont l'arbitre est du même club que l'une des équipes qui jouent. */
function refereeConflictCount(program: Program, pools: readonly (readonly number[])[], clubOf: (seed: number) => string | undefined, positional: boolean): number {
  const seedAt = new Map<string, number>();
  program.pools.forEach((pool, p) => (positional ? [...pools[p]!] : [...pools[p]!].sort((a, b) => a - b)).forEach((seed, k) => seedAt.set(`${pool.id}.${k + 1}`, seed)));
  let n = 0;
  for (const m of program.matches) {
    if (m.stage !== 'pool' || m.home.kind !== 'pos' || m.away.kind !== 'pos' || m.referee.kind !== 'pos') continue;
    const ref = seedAt.get(formatRef(m.referee));
    const club = ref === undefined ? undefined : clubOf(ref);
    if (club === undefined) continue;
    if (club === clubOf(seedAt.get(formatRef(m.home))!) || club === clubOf(seedAt.get(formatRef(m.away))!)) n++;
  }
  return n;
}

/**
 * Répartit les équipes dans les poules du programme en serpentin (A, B, B, A, A, B…),
 * en sautant les poules déjà complètes. Sans classement du tout (premier open), le tirage au sort décide.
 * Ensuite, deux équipes d'un même club sont séparées par des échanges entre poules, en échangeant
 * à chaque fois les têtes de série les plus proches, en déplaçant de préférence les moins bien classées. Dans une poule, la meilleure tête de série prend la place 1.
 * Les matchs de poule ne sont jamais arbitrés par une équipe du même club quand un échange l'évite.
 * Si la séparation est impossible (ex. 3 équipes du même club pour 2 poules), le minimum de conflits est gardé.
 */
export function composePools(program: Program, teams: readonly SeedTeam[], random: Random): Assignment {
  const expected = program.pools.reduce((n, p) => n + p.size, 0);
  if (teams.length !== expected) {
    throw new RangeError(`Le format attend ${expected} équipes, ${teams.length} fournies`);
  }
  if (new Set(teams.map((t) => t.id)).size !== teams.length) throw new RangeError('Équipe en double');

  const order = seedOrder(teams, random);
  const clubById = new Map(teams.map((t) => [t.id, t.club]));
  const clubOf = (seed: number) => clubById.get(order[seed]!);

  // Serpentin : membres de chaque poule sous forme de rangs de tête de série (0 = meilleur).
  const n = program.pools.length;
  const members: number[][] = program.pools.map(() => []);
  let round = 0;
  let i = 0;
  while (i < order.length) {
    const indices = Array.from({ length: n }, (_, k) => k);
    if (round % 2 === 1) indices.reverse();
    for (const p of indices) {
      if (i >= order.length) break;
      if (members[p]!.length >= program.pools[p]!.size) continue;
      members[p]!.push(i++);
    }
    round++;
  }

  // Séparation des clubs : tant qu'un échange réduit les conflits, on prend celui qui bouge le moins les têtes de série.
  let current = conflictsOf(program, members, clubOf);
  while (current > 0) {
    let best: { p: number; a: number; q: number; b: number; cost: number; low: number; conflicts: number } | undefined;
    for (let p = 0; p < n; p++) {
      for (let a = 0; a < members[p]!.length; a++) {
        for (let q = p + 1; q < n; q++) {
          for (let b = 0; b < members[q]!.length; b++) {
            const x = members[p]![a]!;
            const y = members[q]![b]!;
            members[p]![a] = y;
            members[q]![b] = x;
            const conflicts = conflictsOf(program, members, clubOf);
            members[p]![a] = x;
            members[q]![b] = y;
            const cost = Math.abs(x - y);
            if (conflicts < current && (!best || conflicts < best.conflicts || (conflicts === best.conflicts && (cost < best.cost || (cost === best.cost && Math.min(x, y) > best.low))))) {
              best = { p, a, q, b, cost, low: Math.min(x, y), conflicts };
            }
          }
        }
      }
    }
    if (!best) break;
    const x = members[best.p]![best.a]!;
    members[best.p]![best.a] = members[best.q]![best.b]!;
    members[best.q]![best.b] = x;
    current = best.conflicts;
  }

  // Chaque poule est rangée par tête de série : la meilleure prend la place 1.
  for (const m of members) m.sort((a, b) => a - b);

  // Un arbitre du même club que l'un des joueurs est exclu : si le rangement par tête de série le laisse, on échange des places
  // (dans une poule ou entre poules), en bougeant le moins possible.
  let refs = conflictsOf(program, members, clubOf, true);
  const swaps: { p: number; a: number; q: number; b: number }[] = [];
  for (let p = 0; p < n; p++) for (let a = 0; a < members[p]!.length; a++) for (let q = p; q < n; q++) for (let b = q === p ? a + 1 : 0; b < members[q]!.length; b++) swaps.push({ p, a, q, b });
  const apply = (w: { p: number; a: number; q: number; b: number }): number => {
    const x = members[w.p]![w.a]!;
    const y = members[w.q]![w.b]!;
    members[w.p]![w.a] = y;
    members[w.q]![w.b] = x;
    return Math.abs(x - y);
  };
  // Recherche en profondeur croissante (1 à 3 échanges) de la suite d'échanges qui réduit le plus les conflits.
  const find = (depth: number, cost: number): { total: number; cost: number; path: typeof swaps } | undefined => {
    let best: { total: number; cost: number; path: typeof swaps } | undefined;
    for (const w of swaps) {
      const c = cost + apply(w);
      const total = conflictsOf(program, members, clubOf, true);
      let found: typeof best;
      if (total < refs) found = { total, cost: c, path: [w] };
      else if (depth > 1) {
        const inner = find(depth - 1, c);
        if (inner) found = { ...inner, path: [w, ...inner.path] };
      }
      apply(w);
      if (found && (!best || found.total < best.total || (found.total === best.total && found.cost < best.cost))) best = found;
    }
    return best;
  };
  while (refs % PAIR_WEIGHT > 0) {
    let step: ReturnType<typeof find>;
    for (let depth = 1; depth <= 3 && !step; depth++) step = find(depth, 0);
    if (!step) break;
    for (const w of step.path) apply(w);
    refs = step.total;
  }

  const result: Record<string, TeamId> = {};
  program.pools.forEach((pool, p) => {
    members[p]!.forEach((seed, k) => {
      result[`${pool.id}.${k + 1}`] = order[seed]!;
    });
  });
  return result;
}

/** Paires d'équipes du même club placées dans la même poule d'une affectation. */
export function clubConflicts(program: Program, assignment: Assignment, teams: readonly SeedTeam[]): [TeamId, TeamId][] {
  const club = new Map(teams.map((t) => [t.id, t.club]));
  const out: [TeamId, TeamId][] = [];
  for (const pool of program.pools) {
    const ids = Array.from({ length: pool.size }, (_, k) => assignment[`${pool.id}.${k + 1}`]).filter((t): t is TeamId => t !== undefined);
    for (let a = 0; a < ids.length; a++) {
      for (let b = a + 1; b < ids.length; b++) {
        const ca = club.get(ids[a]!);
        if (ca !== undefined && ca === club.get(ids[b]!)) out.push([ids[a]!, ids[b]!]);
      }
    }
  }
  return out;
}

/** Matchs de poule arbitrés par une équipe du même club que l'une des deux équipes qui jouent. */
export function refereeClubConflicts(program: Program, assignment: Assignment, teams: readonly SeedTeam[]): { matchId: string; referee: TeamId }[] {
  const club = new Map(teams.map((t) => [t.id, t.club]));
  const out: { matchId: string; referee: TeamId }[] = [];
  for (const m of program.matches) {
    if (m.stage !== 'pool' || m.home.kind !== 'pos' || m.away.kind !== 'pos' || m.referee.kind !== 'pos') continue;
    const [h, a, r] = [m.home, m.away, m.referee].map((x) => assignment[formatRef(x)]);
    const c = r === undefined ? undefined : club.get(r);
    if (c !== undefined && (c === club.get(h!) || c === club.get(a!))) out.push({ matchId: m.id, referee: r! });
  }
  return out;
}
