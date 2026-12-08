import { TEAM_CATEGORIES } from './account.service';
import { dateLabel } from './season-calendar';

export interface OfferLike {
  season_date_id: string;
  category: string | null;
}

export interface TournamentRef {
  id: string;
  category: string | null;
  season_date_id: string;
}

/** Tournoi déjà créé (calendrier initial) pour la même date et la même catégorie : une attribution le met à jour au lieu d'en créer un second. */
export function existingTournament<T extends TournamentRef>(tournaments: readonly T[], offer: OfferLike): T | undefined {
  return tournaments.find((t) => t.season_date_id === offer.season_date_id && (t.category ?? null) === (offer.category ?? null));
}

/** Nom d'un tournoi attribué : « D5 Open masculin », « F3 Féria ». */
export function hostedTournamentName(kind: string, round: number, category: string | null): string {
  return `${dateLabel(kind, round)} ${category ? (TEAM_CATEGORIES[category] ?? category) : 'Féria'}`;
}

/** Jour du week-end : le samedi donné ou le lendemain. */
export function weekendDay(saturday: string, day: 'saturday' | 'sunday'): string {
  if (day === 'saturday') return saturday;
  const d = new Date(`${saturday}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/** Format et nombre d'équipes par défaut : féria à 12 équipes, open à 8 équipes sur un terrain. */
export function defaultFormat(kind: string): { format_key: string; max_teams: number } {
  return kind === 'feria' ? { format_key: 'feria-12', max_teams: 12 } : { format_key: 'open-8-1t', max_teams: 8 };
}

/** Saison à gérer par défaut : celle en cours aujourd'hui, sinon la prochaine à venir, sinon la plus récente. */
export function currentSeason<T extends { starts_on: string; ends_on: string }>(seasons: readonly T[], today: string): T | null {
  const sorted = seasons.slice().sort((a, b) => a.starts_on.localeCompare(b.starts_on));
  return sorted.find((s) => s.starts_on <= today && today <= s.ends_on) ?? sorted.find((s) => s.starts_on > today) ?? sorted[sorted.length - 1] ?? null;
}

/** Les candidatures sont ouvertes jusqu'à la date limite de la saison (incluse). */
export function offersOpen(closeOn: string | null, today: string): boolean {
  return closeOn !== null && closeOn >= today;
}

/** Souhait d'une candidature : « Dimanche matin », « Samedi », « Après-midi » ou « — ». */
export function wishLabel(day: string | null, half: string | null): string {
  const d = day === 'saturday' ? 'Samedi' : day === 'sunday' ? 'Dimanche' : '';
  const h = half === 'morning' ? 'matin' : half === 'afternoon' ? 'après-midi' : '';
  if (d && h) return `${d} ${h}`;
  return d || (h ? h[0]!.toUpperCase() + h.slice(1) : '—');
}

/** Heure du premier match proposée selon la demi-journée attribuée. */
export function defaultStart(half: 'morning' | 'afternoon' | null | undefined): string {
  return half === 'afternoon' ? '14:00' : '09:45';
}
