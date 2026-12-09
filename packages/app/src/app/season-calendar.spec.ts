import { describe, expect, it } from 'vitest';
import { buildSeasonDates, frDate, frWeekend, isSaturday, nextSeasonDraft } from './season-calendar';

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

  it('signale une date hors des dates de la saison', () => {
    const { errors } = buildSeasonDates(['2026-10-03'], [], '2028-08-19', { starts: '2027-09-01', ends: '2028-06-30' });
    expect(errors).toEqual(['D1 : 3 oct. 2026 est hors de la saison (du 1 sept. 2027 au 30 juin 2028)', 'Finale : 19 août 2028 est hors de la saison (du 1 sept. 2027 au 30 juin 2028)']);
  });

  it('écrit les dates en français', () => {
    expect(frDate('2026-09-01')).toBe('1 sept. 2026');
    expect(frWeekend('2026-09-26')).toBe('26-27 sept. 2026');
    expect(frWeekend('2026-10-31')).toBe('31 oct.-1 nov. 2026');
    expect(frWeekend('2026-12-26')).toBe('26-27 déc. 2026');
  });
});


describe('saison suivante', () => {
  it('décale les week-ends de 52 semaines (même samedi) et les bornes d\'un an', () => {
    const draft = nextSeasonDraft({
      label: '2026/2027', starts_on: '2026-09-01', ends_on: '2027-06-30', hosting_offers_close_on: '2026-07-01',
      season_dates: [
        { kind: 'open', round_number: 2, weekend_start: '2026-10-10' },
        { kind: 'open', round_number: 1, weekend_start: '2026-09-26' },
        { kind: 'feria', round_number: 1, weekend_start: '2026-11-14' },
        { kind: 'final', round_number: 1, weekend_start: '2027-06-12' },
      ],
    });
    expect(draft.label).toBe('2027/2028');
    expect([draft.starts_on, draft.ends_on, draft.hosting_offers_close_on]).toEqual(['2027-09-01', '2028-06-30', '2027-07-01']);
    expect(draft.opens).toEqual(['2027-09-25', '2027-10-09']);
    expect(draft.ferias).toEqual(['2027-11-13']);
    expect(draft.final).toBe('2028-06-10');
    expect(buildSeasonDates(draft.opens, draft.ferias, draft.final, { starts: draft.starts_on, ends: draft.ends_on }).errors).toEqual([]);
  });
});
