import { handicapBonus } from './handicap.js';
import type {
  MatchInput,
  MatchResult,
  MatchSide,
  RuleSet,
  Side,
  SideOutcome,
  SideResult,
} from './types.js';

function assertScore(value: number, label: string): void {
  if (!Number.isInteger(value) || value < 0) {
    throw new RangeError(`Score invalide pour ${label} : ${value}`);
  }
}

function other(side: Side): Side {
  return side === 'home' ? 'away' : 'home';
}

/**
 * Calcule le résultat d'un match : score final (avec grille en feria), points, bonus.
 * Retourne `null` tant que le match n'est ni joué ni forfait.
 */
export function computeMatch(rules: RuleSet, match: MatchInput): MatchResult | null {
  const forfeit = match.forfeit ?? null;
  if (forfeit) return forfeitResult(rules, match, forfeit);

  const { home, away } = match;
  if (home.score === undefined || away.score === undefined) return null;
  assertScore(home.score, home.teamId);
  assertScore(away.score, away.teamId);

  const bonus = gridBonus(rules, home, away);
  const homeScore = home.score + bonus.home;
  const awayScore = away.score + bonus.away;

  const build = (
    side: MatchSide,
    own: number,
    opp: number,
    handicap: number,
  ): SideResult => {
    const margin = own - opp;
    const outcome: SideOutcome = margin > 0 ? 'win' : margin < 0 ? 'loss' : 'draw';
    const matchPoints =
      outcome === 'win' ? rules.points.win : outcome === 'draw' ? rules.points.draw : rules.points.loss;
    return {
      teamId: side.teamId,
      fieldScore: side.score as number,
      handicap,
      score: own,
      matchPoints,
      bonusOffensive: margin >= rules.bonusOffensiveMinMargin ? 1 : 0,
      bonusDefensive: margin < 0 && -margin <= rules.bonusDefensiveMaxMargin ? 1 : 0,
      outcome,
      forfeit: false,
    };
  };

  const homeResult = build(home, homeScore, awayScore, bonus.home);
  const awayResult = build(away, awayScore, homeScore, bonus.away);
  return {
    home: homeResult,
    away: awayResult,
    winner: homeScore > awayScore ? 'home' : homeScore < awayScore ? 'away' : null,
    byForfeit: false,
  };
}

function gridBonus(rules: RuleSet, home: MatchSide, away: MatchSide): { home: number; away: number } {
  if (!rules.handicapLevels) return { home: 0, away: 0 };
  if (!home.category || !away.category) {
    throw new Error('La catégorie des deux équipes est requise pour la grille feria');
  }
  const b = handicapBonus(rules.handicapLevels, home.category, away.category);
  return { home: b.a, away: b.b };
}

/** Victoire par forfait : 5 points, défaite : 0, aucun bonus, aucun essai compté. */
function forfeitResult(rules: RuleSet, match: MatchInput, forfeiting: Side): MatchResult {
  const make = (side: Side): SideResult => {
    const won = side === other(forfeiting);
    return {
      teamId: match[side].teamId,
      fieldScore: 0,
      handicap: 0,
      score: 0,
      matchPoints: won ? rules.points.forfeitWin : rules.points.forfeitLoss,
      bonusOffensive: 0,
      bonusDefensive: 0,
      outcome: won ? 'win' : 'loss',
      forfeit: side === forfeiting,
    };
  };
  return { home: make('home'), away: make('away'), winner: other(forfeiting), byForfeit: true };
}
