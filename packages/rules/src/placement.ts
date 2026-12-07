import { computeMatch } from './match.js';
import type { MatchInput, MatchResult, RuleSet, Side, TeamId } from './types.js';

export type PlacementOutcome =
  | { status: 'decided'; winnerId: TeamId; loserId: TeamId; result: MatchResult; bySuddenDeath: boolean }
  | { status: 'shared_place'; result: MatchResult }
  | { status: 'needs_sudden_death'; result: MatchResult };

/**
 * Résultat d'un match de classement ou d'une finale. En cas d'égalité : mort subite en open
 * (le point marqué compte comme un essai de plus), même place pour les deux équipes en feria.
 * Retourne `null` tant que le match n'est pas joué.
 */
export function resolvePlacementMatch(
  rules: RuleSet,
  match: MatchInput,
  suddenDeathWinner?: Side,
): PlacementOutcome | null {
  const result = computeMatch(rules, match);
  if (!result) return null;

  const decided = (winner: Side, res: MatchResult, bySuddenDeath: boolean): PlacementOutcome => ({
    status: 'decided',
    winnerId: res[winner].teamId,
    loserId: res[winner === 'home' ? 'away' : 'home'].teamId,
    result: res,
    bySuddenDeath,
  });

  if (result.winner) return decided(result.winner, result, false);
  if (rules.placementTie === 'shared_place') return { status: 'shared_place', result };
  if (!suddenDeathWinner) return { status: 'needs_sudden_death', result };

  const side = suddenDeathWinner;
  const withPoint: MatchInput = {
    ...match,
    [side]: { ...match[side], score: (match[side].score as number) + 1 },
  };
  const final = computeMatch(rules, withPoint);
  if (!final?.winner) throw new Error('La mort subite doit départager les équipes');
  return decided(final.winner, final, true);
}

/**
 * Nombre de joueurs sur le terrain en mort subite : 4 au début, un de moins chaque minute.
 * Le plancher à 1 joueur est une hypothèse, à confirmer avec la ligue.
 */
export function suddenDeathPlayersOnField(elapsedSeconds: number): number {
  if (elapsedSeconds < 0) throw new RangeError('Temps négatif');
  return Math.max(1, 4 - Math.floor(elapsedSeconds / 60));
}
