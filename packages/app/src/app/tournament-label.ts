import { TEAM_CATEGORIES, type TournamentRow } from './account.service';
import { dateLabel, frDate } from './season-calendar';

/** « D5 · Open masculin » ou « F3 · Féria ». */
export function tournamentTitle(t: TournamentRow): string {
  const label = dateLabel(t.season_dates.kind, t.season_dates.round_number);
  return `${label} · ${t.category ? (TEAM_CATEGORIES[t.category] ?? t.category) : 'Féria'}`;
}

/** Recherche tolérante : sans accents ni ponctuation, tous les mots saisis doivent se retrouver (« D5 open masculin » trouve « D5 · Open masculin »). */
export function searchMatches(text: string, query: string): boolean {
  const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const hay = norm(text);
  return norm(query).split(' ').filter(Boolean).every((w) => hay.includes(w));
}

export function tournamentWhen(t: TournamentRow): string {
  return `${frDate(t.date)}, ${t.half_day === 'morning' ? 'matin' : 'après-midi'}`;
}

/** Valeur d'un champ datetime-local (heure locale) à partir d'un horaire ISO. */
export function toLocalInput(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function fromLocalInput(value: string): string | null {
  return value ? new Date(value).toISOString() : null;
}

/**
 * Période d'inscription par défaut : ouverture tout de suite, clôture `daysBefore` jours avant le tournoi à 23 h 59 (heure locale).
 * Renvoie null pour la clôture si elle est déjà passée.
 */
export function registrationWindow(date: string, daysBefore: number, now = new Date()): { opens: string; closes: string | null } {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() - daysBefore);
  const p = (n: number) => String(n).padStart(2, '0');
  const close = new Date(`${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T23:59`);
  return { opens: now.toISOString(), closes: close > now ? close.toISOString() : null };
}
