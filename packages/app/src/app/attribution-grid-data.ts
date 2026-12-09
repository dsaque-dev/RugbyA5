import { TEAM_CATEGORIES, type Club, type HostingOffer, type Season, type TournamentRow } from './account.service';
import { existingTournament, wishLabel } from './hosting';
import { dateLabel } from './season-calendar';

export interface GridCell {
  key: string;
  dateId: string;
  dateLabel: string;
  category: string | null;
  title: string;
  host: string;
  candidates: number;
  text: string;
  offers: { id: string; clubName: string; wish: string }[];
}

export interface GridRow {
  dateId: string;
  kind: string;
  round: number;
  weekend: string;
  /** Une case par catégorie (dans l'ordre de TEAM_CATEGORIES) puis la féria ; null quand la colonne ne concerne pas cette date. */
  cells: (GridCell | null)[];
}

const CATEGORIES = Object.keys(TEAM_CATEGORIES);

/**
 * Grille de la saison : dates en lignes, catégories en colonnes. Une féria n'a qu'une case (dernière colonne) ;
 * les opens et la finale ont une case par catégorie. Chaque case : club retenu, « n candidats » ou « — ».
 */
export function attributionGrid(
  season: Pick<Season, 'season_dates'>,
  tournaments: readonly TournamentRow[],
  offers: readonly HostingOffer[],
  clubs: readonly Club[],
): { rows: GridRow[]; progress: { done: number; total: number } } {
  let done = 0;
  let total = 0;
  const rows = season.season_dates
    .slice()
    .sort((a, b) => a.weekend_start.localeCompare(b.weekend_start))
    .map((d): GridRow => {
      const make = (category: string | null): GridCell => {
        const t = existingTournament(tournaments, { season_date_id: d.id, category });
        const pending = offers.filter((o) => o.season_date_id === d.id && (o.category ?? null) === category && o.status === 'proposed');
        const host = t?.clubs?.name ?? '';
        total += 1;
        if (host) done += 1;
        return {
          key: `${d.id}|${category ?? ''}`,
          dateId: d.id,
          dateLabel: dateLabel(d.kind, d.round_number),
          category,
          title: category ? (TEAM_CATEGORIES[category] ?? category) : 'Féria',
          host,
          candidates: pending.length,
          text: host || (pending.length > 0 ? `${pending.length} candidat${pending.length > 1 ? 's' : ''}` : '—'),
          offers: pending.map((o) => ({ id: o.id, clubName: o.clubs?.name ?? clubs.find((c) => c.id === o.club_id)?.name ?? '', wish: wishLabel(o.preferred_day, o.preferred_half_day) })),
        };
      };
      const cells: (GridCell | null)[] = d.kind === 'feria' ? [...CATEGORIES.map(() => null), make(null)] : [...CATEGORIES.map((c) => make(c)), null];
      return { dateId: d.id, kind: d.kind, round: d.round_number, weekend: d.weekend_start, cells };
    });
  return { rows, progress: { done, total } };
}
