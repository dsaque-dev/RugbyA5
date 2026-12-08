/** Points du classement régional pour un tournoi open : 6, 5, 4, 3, 2 pour les cinq premiers, 1 pour toute autre équipe ayant participé. */
const PODIUM_POINTS = [6, 5, 4, 3, 2] as const;

export function regionalPoints(place: number): number {
  if (!Number.isInteger(place) || place < 1) throw new Error(`Place invalide : ${place}`);
  return PODIUM_POINTS[place - 1] ?? 1;
}

/** Résultat d'une équipe à un tournoi open de sa catégorie. */
export interface OpenResult {
  teamId: string;
  place: number;
  /** Différence d'essais sur le tournoi (marqués moins encaissés). */
  triesDiff?: number;
  /** Essais marqués sur le tournoi. */
  tries?: number;
}

/** Totaux déjà acquis avant les tournois fournis (ex. classement officiel de la ligue après D3). */
export interface RegionalBase {
  teamId: string;
  points: number;
  triesDiff: number;
  tries: number;
  participations: number;
}

export interface RegionalStanding {
  teamId: string;
  rank: number;
  points: number;
  triesDiff: number;
  tries: number;
  tournaments: number;
  /** Nombre de fois à chaque place (index 0 = premières places), pour départager. */
  placeCounts: number[];
}

/**
 * Classement régional d'une catégorie : cumul des points de tous les opens joués, à partir de totaux déjà acquis (`base`).
 * Départage, d'après les classements généraux de la ligue : points, puis différence d'essais, puis essais marqués
 * (ce dernier critère est une hypothèse : aucun cas dans les documents), puis nombre de 1res places, de 2es, etc.
 * Les équipes encore à égalité parfaite partagent le même rang.
 */
export function regionalStandings(openResults: readonly (readonly OpenResult[])[], base: readonly RegionalBase[] = []): RegionalStanding[] {
  const teams = new Map<string, { points: number; triesDiff: number; tries: number; tournaments: number; counts: number[] }>();
  for (const b of base) teams.set(b.teamId, { points: b.points, triesDiff: b.triesDiff, tries: b.tries, tournaments: b.participations, counts: [] });
  for (const results of openResults) {
    for (const { teamId, place, triesDiff = 0, tries = 0 } of results) {
      const t = teams.get(teamId) ?? { points: 0, triesDiff: 0, tries: 0, tournaments: 0, counts: [] };
      t.points += regionalPoints(place);
      t.triesDiff += triesDiff;
      t.tries += tries;
      t.tournaments += 1;
      t.counts[place - 1] = (t.counts[place - 1] ?? 0) + 1;
      teams.set(teamId, t);
    }
  }
  const depth = Math.max(0, ...[...teams.values()].map((t) => t.counts.length));
  const rows = [...teams].map(([teamId, t]) => ({
    teamId,
    points: t.points,
    triesDiff: t.triesDiff,
    tries: t.tries,
    tournaments: t.tournaments,
    placeCounts: Array.from({ length: depth }, (_, i) => t.counts[i] ?? 0),
  }));
  const compare = (a: (typeof rows)[number], b: (typeof rows)[number]): number => {
    if (a.points !== b.points) return b.points - a.points;
    if (a.triesDiff !== b.triesDiff) return b.triesDiff - a.triesDiff;
    if (a.tries !== b.tries) return b.tries - a.tries;
    for (let i = 0; i < depth; i++) if (a.placeCounts[i] !== b.placeCounts[i]) return b.placeCounts[i]! - a.placeCounts[i]!;
    return 0;
  };
  rows.sort((a, b) => compare(a, b) || a.teamId.localeCompare(b.teamId));
  return rows.map((r, i) => ({ ...r, rank: i > 0 && compare(rows[i - 1]!, r) === 0 ? 0 : i + 1 })).map((r, i, all) => ({
    ...r,
    rank: r.rank === 0 ? all[i - 1]!.rank : r.rank,
  }));
}
