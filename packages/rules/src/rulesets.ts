import type { CategoryCode, RuleSet } from './types.js';

/** Niveaux de la grille feria : la différence de niveaux donne les essais ajoutés. */
export const FERIA_LEVELS: Readonly<Record<CategoryCode, number>> = {
  OPEN_M: 0,
  P35: 1,
  MIXTE: 2,
  M35: 3,
  OPEN_F: 5,
};

const BASE = {
  points: { win: 4, draw: 2, loss: 0, forfeitWin: 5, forfeitLoss: 0 },
  bonusOffensiveMinMargin: 4,
  bonusDefensiveMaxMargin: 2,
} as const;

/** Championnat open : pas de bonus de grille, mort subite sur les matchs de classement. */
export const OPEN_RULES: RuleSet = {
  version: 'open-2026-27',
  ...BASE,
  handicapLevels: null,
  placementTie: 'sudden_death',
};

/** Feria : bonus de grille, égalité de classement = même place. */
export const FERIA_RULES: RuleSet = {
  version: 'feria-2026-27',
  ...BASE,
  handicapLevels: FERIA_LEVELS,
  placementTie: 'shared_place',
};
