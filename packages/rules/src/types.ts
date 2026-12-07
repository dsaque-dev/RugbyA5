/** Catégories jouées en open et en feria. P35 = masculin +35, M35 = mixte +35. */
export type CategoryCode = 'OPEN_M' | 'P35' | 'MIXTE' | 'M35' | 'OPEN_F';

export type TeamId = string;
export type Side = 'home' | 'away';

/** Comment une égalité sur un match de classement est tranchée. */
export type PlacementTieMode = 'sudden_death' | 'shared_place';

export interface RuleSet {
  /** Identifiant de version, enregistré sur chaque tournoi pour rejouer les anciens résultats. */
  version: string;
  points: {
    win: number;
    draw: number;
    loss: number;
    forfeitWin: number;
    forfeitLoss: number;
  };
  /** Bonus offensif : victoire avec cet écart d'essais ou plus. */
  bonusOffensiveMinMargin: number;
  /** Bonus défensif : défaite avec un écart d'essais de 1 jusqu'à cette valeur. */
  bonusDefensiveMaxMargin: number;
  /**
   * Niveau de chaque catégorie pour la grille de bonus feria (essais ajoutés à l'équipe
   * de niveau le plus élevé). `null` en open : pas de bonus de grille.
   */
  handicapLevels: Readonly<Record<CategoryCode, number>> | null;
  placementTie: PlacementTieMode;
}

export interface MatchSide {
  teamId: TeamId;
  /** Obligatoire quand le jeu de règles a une grille de bonus (feria). */
  category?: CategoryCode;
  /** Score terrain, en essais. Absent tant que le match n'est pas joué. */
  score?: number;
}

export interface MatchInput {
  home: MatchSide;
  away: MatchSide;
  /** Équipe qui déclare forfait, le cas échéant. */
  forfeit?: Side | null;
}

export type SideOutcome = 'win' | 'draw' | 'loss';

export interface SideResult {
  teamId: TeamId;
  /** Score terrain saisi. */
  fieldScore: number;
  /** Essais ajoutés par la grille feria. */
  handicap: number;
  /** Score utilisé pour les points, les bonus et la différence d'essais. */
  score: number;
  /** Points de match (victoire, nul, défaite, forfait), bonus exclus. */
  matchPoints: number;
  bonusOffensive: 0 | 1;
  bonusDefensive: 0 | 1;
  outcome: SideOutcome;
  forfeit: boolean;
}

export interface MatchResult {
  home: SideResult;
  away: SideResult;
  /** Vainqueur, ou `null` pour un nul. */
  winner: Side | null;
  byForfeit: boolean;
}
