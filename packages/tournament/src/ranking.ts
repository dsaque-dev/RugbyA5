import { placementPlaces, rankGroup, type TeamId } from '@rugby-a5/rules';
import type { TournamentSetup, TournamentState } from './types.js';

export interface FinalPlace {
  place: number;
  /** Équipe qui a cette place, une fois connue. */
  teamId?: TeamId;
  /** Féria : deux équipes à égalité sur un match de places finales partagent la place (la seconde est dans `sharedWith`). */
  sharedWith?: TeamId;
}

/**
 * Classement final (places 1 à N) : les équipes dont aucun match de classement ne décide de la place (poule unique,
 * 4e de la poule de 4 dans un format à 7 équipes…) la prennent à la fin de leur poule ; les autres après leur match
 * de places (le vainqueur prend la meilleure place, le perdant l'autre, ou les deux la même place en féria).
 */
export function finalRanking(setup: TournamentSetup, state: TournamentState): FinalPlace[] {
  const { program } = setup;
  const total = program.pools.reduce((n, p) => n + p.size, 0);
  const places = new Map<number, FinalPlace>(Array.from({ length: total }, (_, i) => [i + 1, { place: i + 1 }]));
  const info = placementPlaces(program);

  // Rangs qui ne jouent aucun match de classement : place fixée par le classement de poule.
  const playsPlacement = new Set<number>();
  for (const m of program.matches) {
    for (const r of [m.home, m.away]) if (r.kind === 'rank') playsPlacement.add(r.rank);
  }
  const maxRank = Math.max(...program.pools.map((p) => p.size));
  for (let rank = 1; rank <= maxRank; rank++) {
    if (playsPlacement.has(rank)) continue;
    const group = rankGroup(program, rank);
    if (!group || group.lo !== group.hi) continue;
    const pool = state.pools.find((p) => program.pools.find((q) => q.id === p.id)!.size >= rank);
    const row = pool?.complete ? pool.standings[rank - 1] : undefined;
    if (row) places.set(group.lo, { place: group.lo, teamId: row.teamId });
  }

  for (const m of state.matches) {
    const p = info.get(m.id);
    if (!p?.decidesPlaces || m.status !== 'played') continue;
    if (m.sharedPlace && m.homeId && m.awayId) {
      places.set(p.lo, { place: p.lo, teamId: m.homeId, sharedWith: m.awayId });
      places.delete(p.hi);
    } else if (m.winnerId && m.loserId) {
      places.set(p.lo, { place: p.lo, teamId: m.winnerId });
      places.set(p.hi, { place: p.hi, teamId: m.loserId });
    }
  }
  return [...places.values()].sort((a, b) => a.place - b.place);
}
