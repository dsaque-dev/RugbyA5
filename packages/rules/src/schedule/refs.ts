import type { TeamRef } from './types.js';

/**
 * Lit une référence écrite en texte :
 *  "A.1" ou "A1" (place), "P2.3", "#1:A" ou "#1A" (classement), "W:M7T1", "L:M7T1",
 *  "any(#3:A|#3:B)".
 */
export function parseRef(text: string): TeamRef {
  const s = text.trim();
  let m = /^any\((.+)\)$/.exec(s);
  if (m) return { kind: 'any', refs: m[1]!.split('|').map(parseRef) };
  m = /^([WL]):(.+)$/.exec(s);
  if (m) return { kind: m[1] === 'W' ? 'winner' : 'loser', match: m[2]! };
  m = /^#(\d+):(.+)$/.exec(s) ?? /^#(\d+)([A-Z])$/.exec(s);
  if (m) return { kind: 'rank', pool: m[2]!, rank: Number(m[1]) };
  m = /^(.+)\.(\d+)$/.exec(s) ?? /^([A-Z])(\d+)$/.exec(s);
  if (m) return { kind: 'pos', pool: m[1]!, n: Number(m[2]) };
  throw new Error(`Référence d'équipe illisible : "${text}"`);
}

export function formatRef(ref: TeamRef): string {
  switch (ref.kind) {
    case 'pos':
      return `${ref.pool}.${ref.n}`;
    case 'rank':
      return `#${ref.rank}:${ref.pool}`;
    case 'winner':
      return `W:${ref.match}`;
    case 'loser':
      return `L:${ref.match}`;
    case 'any':
      return `any(${ref.refs.map(formatRef).join('|')})`;
  }
}

/** Références simples (hors `any`) qui désignent une équipe dans un créneau. */
export function flattenRef(ref: TeamRef): TeamRef[] {
  return ref.kind === 'any' ? ref.refs.flatMap(flattenRef) : [ref];
}
