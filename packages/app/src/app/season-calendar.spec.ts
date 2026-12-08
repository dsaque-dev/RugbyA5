import { describe, expect, it } from 'vitest';
import { buildSeasonDates, frDate, frWeekend, isSaturday } from './season-calendar';

describe('calendrier de saison', () => {
  it('reconnaît les samedis', () => {
    expect(isSaturday('2026-12-12')).toBe(true);
    expect(isSaturday('2026-12-13')).toBe(false);
    expect(isSaturday('')).toBe(false);
  });

  it('numérote opens, férias et finale', () => {
    const { rows, errors } = buildSeasonDates(['2026-10-03', '2026-10-17'], ['2026-10-10'], '2027-06-12');
    expect(errors).toEqual([]);
    expect(rows.map((r) => `${r.kind}${r.round_number}`)).toEqual(['open1', 'open2', 'feria1', 'final1']);
  });

  it('signale date manquante, jour qui n\'est pas un samedi et week-end en double', () => {
    const { errors } = buildSeasonDates(['2026-10-03', ''], ['2026-10-04', '2026-10-03'], '');
    expect(errors).toEqual(['D2 : date manquante', "F1 : 2026-10-04 n'est pas un samedi", 'F2 : même week-end que D1']);
  });

  it('écrit les dates en français', () => {
    expect(frDate('2026-09-01')).toBe('1 sept. 2026');
    expect(frWeekend('2026-09-26')).toBe('26-27 sept. 2026');
    expect(frWeekend('2026-10-31')).toBe('31 oct.-1 nov. 2026');
    expect(frWeekend('2026-12-26')).toBe('26-27 déc. 2026');
  });
});
