import type { MatchResult, SideResult, TeamId } from './types.js';

export interface StandingRow {
  teamId: TeamId;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  /** Points de match, bonus exclus. */
  matchPoints: number;
  bonusOffensive: number;
  bonusDefensive: number;
  /** Total : points de match + bonus. */
  points: number;
  triesFor: number;
  triesAgainst: number;
  triesDiff: number;
  /** Rang à égalité parfaite partagé (1, 2, 2, 4). */
  rank: number;
  /** Vrai si une autre équipe est à égalité sur les trois critères : règle de la ligue à demander, à trancher à la main en attendant. */
  tied: boolean;
}

function empty(teamId: TeamId): StandingRow {
  return {
    teamId, played: 0, wins: 0, draws: 0, losses: 0, matchPoints: 0,
    bonusOffensive: 0, bonusDefensive: 0, points: 0,
    triesFor: 0, triesAgainst: 0, triesDiff: 0, rank: 0, tied: false,
  };
}

function add(row: StandingRow, own: SideResult, opp: SideResult): void {
  row.played += 1;
  if (own.outcome === 'win') row.wins += 1;
  else if (own.outcome === 'draw') row.draws += 1;
  else row.losses += 1;
  row.matchPoints += own.matchPoints;
  row.bonusOffensive += own.bonusOffensive;
  row.bonusDefensive += own.bonusDefensive;
  row.points += own.matchPoints + own.bonusOffensive + own.bonusDefensive;
  row.triesFor += own.score;
  row.triesAgainst += opp.score;
  row.triesDiff += own.score - opp.score;
}

/**
 * Classement d'une poule : points (bonus compris), puis différence d'essais cumulée (la plus
 * grande ; une différence négative proche de 0 vaut mieux), puis nombre d'essais marqués.
 * Pas de confrontation directe. Les équipes sans match apparaissent avec des zéros.
 */
export function computeStandings(teamIds: readonly TeamId[], results: readonly MatchResult[]): StandingRow[] {
  const rows = new Map<TeamId, StandingRow>(teamIds.map((id) => [id, empty(id)]));
  for (const r of results) {
    const home = rows.get(r.home.teamId);
    const away = rows.get(r.away.teamId);
    if (!home || !away) throw new Error(`Équipe inconnue dans un résultat : ${r.home.teamId} / ${r.away.teamId}`);
    add(home, r.home, r.away);
    add(away, r.away, r.home);
  }
  const sorted = [...rows.values()].sort(
    (a, b) => b.points - a.points || b.triesDiff - a.triesDiff || b.triesFor - a.triesFor,
  );
  const same = (a: StandingRow, b: StandingRow): boolean =>
    a.points === b.points && a.triesDiff === b.triesDiff && a.triesFor === b.triesFor;
  sorted.forEach((row, i) => {
    const prev = sorted[i - 1];
    row.rank = prev && same(prev, row) ? prev.rank : i + 1;
    row.tied = sorted.some((o) => o !== row && same(o, row));
  });
  return sorted;
}
