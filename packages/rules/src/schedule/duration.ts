import { maxMatchesPerTeam, slotCount } from './validate.js';
import type { Program } from './types.js';

export const HALF_MINUTES_CANDIDATES = [7, 6, 5] as const;

/**
 * Durée de mi-temps recommandée : la plus longue parmi 7, 6 et 5 minutes telle que
 * le temps de jeu maximal d'une équipe reste dans la limite et que le programme tienne dans la plage horaire.
 * Retourne null si même 5 minutes ne conviennent pas.
 */
export function recommendHalfMinutes(
  program: Program,
  opts: { transitionMinutes: number; windowMinutes: number; maxPlayMinutes?: number },
): number | null {
  const maxPlay = opts.maxPlayMinutes ?? 60;
  const matches = Math.max(0, ...maxMatchesPerTeam(program).values());
  const slots = slotCount(program);
  for (const h of HALF_MINUTES_CANDIDATES) {
    if (matches * 2 * h <= maxPlay && slots * (2 * h + opts.transitionMinutes) <= opts.windowMinutes) return h;
  }
  return null;
}

/** Heure de début (minutes depuis minuit) d'un créneau. */
export function slotStartMinutes(startMinutes: number, slot: number, halfMinutes: number, transitionMinutes: number): number {
  return startMinutes + slot * (2 * halfMinutes + transitionMinutes);
}
