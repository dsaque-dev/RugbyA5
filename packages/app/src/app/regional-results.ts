import { regionalPoints } from '@rugby-a5/tournament';
import type { FinalPlace, TournamentState } from '@rugby-a5/tournament';
import type { StoredTournament } from './storage';

export interface RegionalRow {
  /** Équipe de la base. */
  teamId: string;
  name: string;
  place: number;
  triesDiff: number;
  tries: number;
  points: number;
}

export interface RegionalOutcome {
  category: string;
  season: string | undefined;
  round: number;
  rows: RegionalRow[];
  /** Équipes saisies à la main, sans équipe de la base : elles ne marquent pas de points. */
  skipped: string[];
}

/** Un tournoi compte pour le classement régional s'il est un open d'une catégorie classée, rattaché à une date D du calendrier. */
export function countsForRegional(t: Pick<StoredTournament, 'category' | 'dateLabel'>): boolean {
  return !!t.category && t.category !== 'M50' && /^D\d+$/.test(t.dateLabel ?? '');
}

export function isComplete(state: TournamentState): boolean {
  return state.matches.length > 0 && state.matches.every((m) => m.status === 'played');
}

/** Résultat d'un open pour le classement régional : place (points 6-5-4-3-2-1), différence d'essais et essais marqués. */
export function openResultsFor(t: StoredTournament, state: TournamentState, ranking: readonly FinalPlace[]): RegionalOutcome | null {
  if (!countsForRegional(t)) return null;
  const tries = new Map<string, { for: number; against: number }>();
  const add = (id: string | undefined, f: number, a: number) => {
    if (!id) return;
    const cur = tries.get(id) ?? { for: 0, against: 0 };
    tries.set(id, { for: cur.for + f, against: cur.against + a });
  };
  for (const m of state.matches) {
    if (m.status !== 'played' || m.homeScore === undefined || m.awayScore === undefined) continue;
    add(m.homeId, m.homeScore, m.awayScore);
    add(m.awayId, m.awayScore, m.homeScore);
  }
  const placeOf = new Map<string, number>();
  for (const r of ranking) {
    if (r.teamId) placeOf.set(r.teamId, r.place);
    if (r.sharedWith) placeOf.set(r.sharedWith, r.place);
  }
  const rows: RegionalRow[] = [];
  const skipped: string[] = [];
  for (const team of t.teams) {
    const place = placeOf.get(team.id);
    if (place === undefined) continue;
    if (!team.dbTeamId) {
      skipped.push(team.name);
      continue;
    }
    const tr = tries.get(team.id) ?? { for: 0, against: 0 };
    rows.push({ teamId: team.dbTeamId, name: team.name, place, triesDiff: tr.for - tr.against, tries: tr.for, points: regionalPoints(place) });
  }
  rows.sort((a, b) => a.place - b.place);
  return { category: t.category!, season: t.season, round: Number(t.dateLabel!.slice(1)), rows, skipped };
}
