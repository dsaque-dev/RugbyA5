import type { CategoryCode } from './types.js';

/**
 * Essais ajoutés par la grille feria : l'équipe de la catégorie de niveau le plus élevé
 * reçoit la différence de niveaux ; la même catégorie ne donne rien.
 */
export function handicapBonus(
  levels: Readonly<Record<CategoryCode, number>>,
  a: CategoryCode,
  b: CategoryCode,
): { a: number; b: number } {
  const diff = levels[a] - levels[b];
  return { a: diff > 0 ? diff : 0, b: diff < 0 ? -diff : 0 };
}
