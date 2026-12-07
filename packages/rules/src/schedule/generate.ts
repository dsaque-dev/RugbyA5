import { buildProgram, type RawMatch } from './program.js';
import type { Program } from './types.js';

export interface RefereeNeed {
  /** Créneau du match. */
  slot: number;
  /** Équipes qui jouent dans ce créneau, sur tous les terrains (clés de référence). */
  playing: ReadonlySet<string>;
  /** Équipes qui peuvent arbitrer ce match. */
  candidates: readonly string[];
  /** Équipes qui viennent de jouer (créneau précédent) : à éviter pour ne pas perdre de temps. */
  justPlayed?: ReadonlySet<string>;
}

/**
 * Choisit un arbitre par match. Contraintes strictes : jamais une équipe qui joue dans le créneau,
 * jamais deux fois la même équipe dans un créneau. Préférences, dans cet ordre : le moins possible d'arbitres
 * qui viennent de jouer (autorisé seulement si c'est impossible autrement), puis le nombre d'arbitrages par équipe
 * le plus bas possible. Recherche avec retour arrière ; retourne null si aucune solution n'existe.
 */
export function assignReferees(needs: readonly RefereeNeed[]): string[] | null {
  // 1. Meilleure solution sans limite de charge : fixe le nombre d'arbitres fatigués à ne pas dépasser.
  const free = search(needs, needs.length, needs.length);
  if (!free) return null;
  const budget = countTired(needs, free);
  // 2. Charge par équipe la plus basse possible sans dépasser ce nombre d'arbitres fatigués.
  const universe = new Set(needs.flatMap((n) => n.candidates)).size;
  for (let cap = Math.max(1, Math.ceil(needs.length / Math.max(1, universe))); cap < needs.length; cap++) {
    const solution = search(needs, cap, budget);
    if (solution) return solution;
  }
  return free;
}

function countTired(needs: readonly RefereeNeed[], referees: readonly string[]): number {
  return needs.filter((n, i) => n.justPlayed?.has(referees[i]!) ?? false).length;
}

const NODE_LIMIT = 200_000;

function search(needs: readonly RefereeNeed[], cap: number, tiredBudget: number): string[] | null {
  const counts = new Map<string, number>();
  const usedInSlot = new Map<number, Set<string>>();
  const result: string[] = new Array(needs.length);
  let tired = 0;
  let nodes = 0;
  const solve = (i: number): boolean => {
    if (i === needs.length) return true;
    if (++nodes > NODE_LIMIT) return false;
    const need = needs[i]!;
    const used = usedInSlot.get(need.slot) ?? new Set<string>();
    const isTired = (c: string) => need.justPlayed?.has(c) ?? false;
    const options = need.candidates
      .filter((c) => !need.playing.has(c) && !used.has(c) && (counts.get(c) ?? 0) < cap)
      .sort((a, b) => Number(isTired(a)) - Number(isTired(b)) || (counts.get(a) ?? 0) - (counts.get(b) ?? 0));
    for (const c of options) {
      const t = isTired(c) ? 1 : 0;
      if (tired + t > tiredBudget) continue;
      tired += t;
      counts.set(c, (counts.get(c) ?? 0) + 1);
      used.add(c);
      usedInSlot.set(need.slot, used);
      result[i] = c;
      if (solve(i + 1)) return true;
      tired -= t;
      counts.set(c, counts.get(c)! - 1);
      used.delete(c);
    }
    return false;
  };
  return solve(0) ? result : null;
}

/** Ordre des matchs d'une poule de 4 jouée sur un terrain, comme dans le programme de la ligue. */
const POOL4_ORDER = [[1, 2], [3, 4], [1, 3], [2, 4], [1, 4], [2, 3]] as const;

/**
 * Féria à 16 équipes : 4 poules de 4, une par terrain (T1 à T4), 6 créneaux ; puis 4 niveaux de classement
 * (les 1ers, 2es, 3es et 4es de poule) : demi-finales, puis finale et match pour la 3e place du niveau.
 * Au total 40 matchs en 10 créneaux. Arbitres : équipes libres du créneau, réparties au plus juste.
 */
export function generateFeria16(): Program {
  const pools = [1, 2, 3, 4].map((n) => `P${n}`);
  const pos = (pool: string, n: number) => `${pool}.${n}`;

  // Phase de poule.
  const poolNeeds: RefereeNeed[] = [];
  const poolRows: { slot: number; field: number; home: string; away: string }[] = [];
  POOL4_ORDER.forEach(([i, j], slot) => {
    const playing = new Set<string>();
    const previous = new Set<string>(slot === 0 ? [] : POOL4_ORDER[slot - 1]!.flatMap((n) => pools.map((p) => pos(p, n))));
    pools.forEach((pool, f) => {
      playing.add(pos(pool, i));
      playing.add(pos(pool, j));
      poolRows.push({ slot, field: f + 1, home: pos(pool, i), away: pos(pool, j) });
    });
    // Un arbitre issu d'une autre poule, de préférence ; sinon libre.
    pools.forEach((pool) => {
      const others = pools.filter((p) => p !== pool).flatMap((p) => [1, 2, 3, 4].map((n) => pos(p, n)));
      poolNeeds.push({ slot, playing, candidates: others, justPlayed: previous });
    });
  });
  const poolReferees = assignReferees(poolNeeds);
  if (!poolReferees) throw new Error('Aucun arbitrage possible pour la phase de poule');
  const pool: RawMatch[] = poolRows.map((r, k) => [r.slot, r.field, r.home, r.away, poolReferees[k]!] as const);

  // Niveaux de classement : (rang, créneau des demi-finales, terrains de départ).
  const levels = [
    { rank: 4, semiSlot: 6, fields: [1, 2] },
    { rank: 3, semiSlot: 6, fields: [3, 4] },
    { rank: 2, semiSlot: 7, fields: [1, 2] },
    { rank: 1, semiSlot: 7, fields: [3, 4] },
  ] as const;
  const rankRef = (rank: number, p: string) => `#${rank}:${p}`;
  const idAt = (slot: number, field: number) => `M${slot + 1}T${field}`;

  type Row = { slot: number; field: number; home: string; away: string };
  const rows: Row[] = [];
  for (const lv of levels) {
    const [f1, f2] = lv.fields;
    rows.push({ slot: lv.semiSlot, field: f1, home: rankRef(lv.rank, 'P1'), away: rankRef(lv.rank, 'P2') });
    rows.push({ slot: lv.semiSlot, field: f2, home: rankRef(lv.rank, 'P3'), away: rankRef(lv.rank, 'P4') });
    const finalSlot = lv.semiSlot + 2;
    rows.push({ slot: finalSlot, field: f1, home: `W:${idAt(lv.semiSlot, f1)}`, away: `W:${idAt(lv.semiSlot, f2)}` });
    rows.push({ slot: finalSlot, field: f2, home: `L:${idAt(lv.semiSlot, f1)}`, away: `L:${idAt(lv.semiSlot, f2)}` });
  }
  rows.sort((a, b) => a.slot - b.slot || a.field - b.field);

  // Arbitres du classement : équipes des deux autres niveaux, libres dans le créneau.
  const slotLevels = new Map<number, number[]>();
  for (const lv of levels) slotLevels.set(lv.semiSlot, [...(slotLevels.get(lv.semiSlot) ?? []), lv.rank]);
  const needs: RefereeNeed[] = rows.map((r) => {
    const playingRanks = slotLevels.get(r.slot) ?? slotLevels.get(r.slot - 2) ?? [];
    const free = [1, 2, 3, 4].filter((k) => !playingRanks.includes(k));
    return {
      slot: r.slot,
      playing: new Set(rows.filter((x) => x.slot === r.slot).flatMap((x) => [x.home, x.away])),
      candidates: free.flatMap((k) => pools.map((p) => rankRef(k, p))),
      justPlayed: new Set(rows.filter((x) => x.slot === r.slot - 1).flatMap((x) => [x.home, x.away])),
    };
  });
  const referees = assignReferees(needs);
  if (!referees) throw new Error('Aucun arbitrage possible pour les matchs de classement');
  const placement: RawMatch[] = rows.map((r, k) => [r.slot, r.field, r.home, r.away, referees[k]!] as const);

  return buildProgram({
    pools: pools.map((id) => ({ id, size: 4 })),
    fields: 4,
    pool,
    placement,
  });
}
