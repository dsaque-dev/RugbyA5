import type { Program, ProgramMatch, TeamRef } from './types.js';

export interface PlaceRange {
  /** Meilleure place en jeu (1 = première). */
  lo: number;
  /** Moins bonne place en jeu. */
  hi: number;
}

export interface MatchPlaces extends PlaceRange {
  /** Vrai si le match décide des places (aucun match ne dépend de son résultat) : le vainqueur prend `lo`, le perdant `hi`. */
  decidesPlaces: boolean;
}

/** Groupe des équipes classées n-ièmes de leur poule : places qu'il occupe dans le classement final. */
export function rankGroup(program: Program, rank: number): PlaceRange | null {
  const size = program.pools.filter((p) => p.size >= rank).length;
  if (size === 0) return null;
  const before = program.pools.reduce((n, p) => n + Math.min(rank - 1, p.size), 0);
  return { lo: before + 1, hi: before + size };
}

/**
 * Places en jeu dans chaque match de classement : un match entre équipes de même rang joue les places du groupe
 * de ce rang (ex. 3es de poule : places 5 à 6) ; un match entre vainqueurs joue la moitié haute des places
 * de ses matchs d'origine, un match entre perdants la moitié basse (féria : 9 à 12, puis 9-10 et 11-12).
 */
export function placementPlaces(program: Program): Map<string, MatchPlaces> {
  const sorted = [...program.matches].sort((a, b) => a.slot - b.slot || a.field - b.field);
  const range = new Map<string, PlaceRange>();
  const fed = new Set<string>();
  for (const m of program.matches) {
    for (const r of [m.home, m.away]) if (r.kind === 'winner' || r.kind === 'loser') fed.add(r.match);
  }

  const refRange = (r: TeamRef): PlaceRange | null => {
    if (r.kind === 'rank') return rankGroup(program, r.rank);
    if (r.kind === 'winner' || r.kind === 'loser') {
      const f = range.get(r.match);
      if (!f) return null;
      const size = f.hi - f.lo + 1;
      const half = Math.floor(size / 2);
      return r.kind === 'winner' ? { lo: f.lo, hi: f.lo + half - 1 } : { lo: f.lo + half, hi: f.hi };
    }
    return null;
  };

  const out = new Map<string, MatchPlaces>();
  for (const m of sorted as ProgramMatch[]) {
    if (m.stage !== 'placement') continue;
    const a = refRange(m.home);
    const b = refRange(m.away);
    if (!a || !b) continue;
    const r = { lo: Math.min(a.lo, b.lo), hi: Math.max(a.hi, b.hi) };
    range.set(m.id, r);
    out.set(m.id, { ...r, decidesPlaces: !fed.has(m.id) });
  }
  return out;
}
