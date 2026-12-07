import type { CategoryCode, MatchInput, Side } from '../src/index.js';

export function match(
  homeScore: number | undefined,
  awayScore: number | undefined,
  opts: { home?: CategoryCode; away?: CategoryCode; forfeit?: Side } = {},
): MatchInput {
  return {
    home: { teamId: 'H', ...(opts.home ? { category: opts.home } : {}), ...(homeScore !== undefined ? { score: homeScore } : {}) },
    away: { teamId: 'A', ...(opts.away ? { category: opts.away } : {}), ...(awayScore !== undefined ? { score: awayScore } : {}) },
    ...(opts.forfeit ? { forfeit: opts.forfeit } : {}),
  };
}
