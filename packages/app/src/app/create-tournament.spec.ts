import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { AccountService } from './account.service';
import { CreateTournament } from './create-tournament';
import { TournamentService } from './tournament.service';

function setup() {
  const seasons = [
    {
      id: 's1',
      label: '2026/2027',
      starts_on: '2026-09-01',
      ends_on: '2027-06-30',
      hosting_offers_close_on: null,
      season_dates: [
        { kind: 'open', round_number: 5, weekend_start: '2026-12-12' },
        { kind: 'feria', round_number: 3, weekend_start: '2026-12-05' },
        { kind: 'final', round_number: 1, weekend_start: '2027-05-22' },
      ],
    },
  ];
  TestBed.configureTestingModule({
    providers: [
      { provide: AccountService, useValue: { seasons: () => seasons } },
      { provide: TournamentService, useValue: {} },
    ],
  });
  return TestBed.createComponent(CreateTournament).componentInstance as unknown as Record<string, any>;
}

describe('Nouveau tournoi : calendrier', () => {
  it('propose toutes les dates sauf la finale, puis filtre par type', () => {
    const c = setup();
    expect(c['calendar']().map((d: { label: string }) => d.label)).toEqual(['F3', 'D5']);
    c['setKind']('open');
    expect(c['calendar']().map((d: { label: string }) => d.label)).toEqual(['D5']);
  });

  it('choisir une date en déduit le type, propose le jour (dimanche) et pré-remplit le nom', () => {
    const c = setup();
    c['setCalendarDate']('s1|open|5');
    expect(c['kind']()).toBe('open');
    expect(c['date']()).toBe('2026-12-13');
    c['setCategory']('OPEN_F');
    expect(c['name']()).toBe('D5 Open féminin');
    expect(c['weekendMin']()).toBe('2026-12-12');
    expect(c['weekendMax']()).toBe('2026-12-13');
  });

  it('une féria n\'a pas de catégorie et ne propose que les formats de féria', () => {
    const c = setup();
    c['setCalendarDate']('s1|feria|3');
    expect(c['name']()).toBe('F3 Féria');
    expect(c['availableFormats']().every((f: { feria: boolean }) => f.feria)).toBe(true);
    expect(c['format']().feria).toBe(true);
  });

  it('un nom modifié à la main n\'est plus écrasé', () => {
    const c = setup();
    c['setCalendarDate']('s1|open|5');
    c['editName']('D5 Open masculin, Rueil');
    c['setCategory']('P35');
    expect(c['name']()).toBe('D5 Open masculin, Rueil');
  });
});
