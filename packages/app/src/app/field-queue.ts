import type { MatchState, SignRole } from '@rugby-a5/tournament';
import { missingSignatures } from './signature';

/** Numéros des terrains du programme, dans l'ordre. */
export function fieldNumbers(matches: readonly MatchState[]): number[] {
  return [...new Set(matches.map((m) => m.field))].sort((a, b) => a - b);
}

/** Un match reste à l'écran du terrain tant qu'il reste à jouer, à départager ou à signer (sauf signatures reportées). */
export function isOpen(m: MatchState, skipped: ReadonlySet<string>): boolean {
  if (!m.homeId || !m.awayId) return false;
  if (m.status === 'ready' || m.status === 'needs_sudden_death') return true;
  if (m.status !== 'played' || m.forfeit || skipped.has(m.id)) return false;
  return missingSignatures(m.signatures).length > 0;
}

/** Les matchs d'un terrain encore ouverts, dans l'ordre du programme : le premier est « en cours ». */
export function fieldQueue(matches: readonly MatchState[], field: number, skipped: ReadonlySet<string> = new Set()): MatchState[] {
  return matches.filter((m) => m.field === field && isOpen(m, skipped)).sort((a, b) => a.slot - b.slot);
}

/** Prochaine signature à recueillir : capitaine de chaque équipe, puis un arbitre ; undefined quand le match est signé. */
export function nextSignRole(m: MatchState): Exclude<SignRole, 'referee2'> | undefined {
  return missingSignatures(m.signatures)[0];
}
