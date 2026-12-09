import { describe, expect, it } from 'vitest';
import type { HostingOffer, TournamentRow } from './account.service';
import { attributionGrid } from './attribution-grid-data';

const season = { season_dates: [
  { id: 'd2', kind: 'feria', round_number: 1, weekend_start: '2026-11-14' },
  { id: 'd1', kind: 'open', round_number: 1, weekend_start: '2026-09-26' },
] };
const tournament = (id: string, dateId: string, category: string | null, club: string | null) => ({ id, season_date_id: dateId, category, clubs: club ? { name: club } : null }) as unknown as TournamentRow;
const offer = (id: string, dateId: string, category: string | null, status: HostingOffer['status'] = 'proposed') =>
  ({ id, season_date_id: dateId, category, status, club_id: 'c', clubs: { name: 'RC Test' }, preferred_day: 'sunday', preferred_half_day: null }) as unknown as HostingOffer;

describe("grille d'attribution", () => {
  const g = attributionGrid(season, [tournament('t1', 'd1', 'OPEN_M', 'RC Paris'), tournament('t2', 'd1', 'OPEN_F', null), tournament('t3', 'd2', null, null)], [offer('o1', 'd1', 'OPEN_F'), offer('o2', 'd1', 'OPEN_F'), offer('o3', 'd1', 'P35', 'accepted')], []);

  it('ordonne les dates et place la féria dans sa colonne', () => {
    expect(g.rows.map((r) => r.dateId)).toEqual(['d1', 'd2']);
    expect(g.rows[0]!.cells.at(-1)).toBeNull();
    expect(g.rows[1]!.cells.slice(0, 6).every((c) => c === null)).toBe(true);
    expect(g.rows[1]!.cells.at(-1)!.title).toBe('Féria');
  });

  it('indique le club retenu, les candidats ou rien', () => {
    const open = g.rows[0]!.cells.filter(Boolean);
    expect(open.find((c) => c!.category === 'OPEN_M')!.text).toBe('RC Paris');
    expect(open.find((c) => c!.category === 'OPEN_F')!.text).toBe('2 candidats');
    expect(open.find((c) => c!.category === 'MIXTE')!.text).toBe('—');
  });

  it("compte l'avancement sur toutes les cases", () => {
    expect(g.progress).toEqual({ done: 1, total: 7 });
  });
});
