import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { AccountService } from './account.service';
import { CreateTournament } from './create-tournament';
import { TournamentService } from './tournament.service';

const club = { id: 'c1', code: 'FFB', name: 'Funky Five' };
const teams = [
  { id: 't1', name: 'Bears', category: 'OPEN_M', club },
  { id: 't2', name: 'Cubs', category: 'OPEN_M', club },
  { id: 't3', name: 'Grizzlies', category: 'OPEN_M', club },
  { id: 't4', name: 'Amazones', category: 'OPEN_F', club },
];
const tournaments = [
  { id: 'T5M', category: 'OPEN_M', date: '2026-12-12', half_day: 'afternoon', season_dates: { kind: 'open', round_number: 5 } },
  { id: 'T3', category: null, season_dates: { kind: 'feria', round_number: 3 } },
];
const registrations = [
  { id: 'r1', tournament_id: 'T5M', team_id: 't1', category: 'OPEN_M', status: 'registered' },
  { id: 'r2', tournament_id: 'T5M', team_id: 't2', category: 'OPEN_M', status: 'registered' },
  { id: 'r3', tournament_id: 'T5M', team_id: 't3', category: 'OPEN_M', status: 'declined' },
  { id: 'r4', tournament_id: 'T3', team_id: 't4', category: 'OPEN_F', status: 'accepted' },
];

const rankings = [{ team_id: 't2', category: 'OPEN_M', rank: 1 }, { team_id: 't1', category: 'OPEN_M', rank: 4 }];

function setup(forTournament?: string) {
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
      { provide: AccountService, useValue: { seasons: () => seasons, tournaments: () => tournaments, registrations: () => registrations, teams: () => teams, rankings: () => rankings } },
      { provide: TournamentService, useValue: {} },
    ],
  });
  const fixture = TestBed.createComponent(CreateTournament);
  if (forTournament) fixture.componentRef.setInput('forTournament', forTournament);
  fixture.detectChanges();
  return fixture.componentInstance as unknown as Record<string, any>;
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

  it("reprend le jour et la demi-journée attribués au club", () => {
    const c = setup();
    c['setCalendarDate']('s1|open|5');
    expect(c['date']()).toBe('2026-12-13');
    c['setCategory']('OPEN_M');
    expect(c['date']()).toBe('2026-12-12');
    expect(c['start']()).toBe('14:00');
  });

  it("« Préparer le programme » : date, catégorie, jour, heure et inscrits sont préremplis", () => {
    const c = setup('T5M');
    expect(c['kind']()).toBe('open');
    expect(c['category']()).toBe('OPEN_M');
    expect(c['date']()).toBe('2026-12-12');
    expect(c['start']()).toBe('14:00');
    expect(c['name']()).toBe('D5 Open masculin');
    expect(c['chosenCount']()).toBe(2);
  });

  it('la durée proposée suit le programme : nombre de créneaux, mi-temps et transition', () => {
    const c = setup();
    c['setFormat']('open-8-1t');
    c['start'].set('09:45');
    const slots = c['slots']();
    const half = c['half']();
    expect(c['slotMinutes']()).toBe(2 * half + 2);
    expect(c['lastMatchStart']()).toBe(9 * 60 + 45 + (slots - 1) * (2 * half + 2));
    expect(c['programEnd']()).toBe(9 * 60 + 45 + slots * (2 * half + 2) - 2);
    expect(c['windowTouched']()).toBe(false);
    // durée disponible = durée du programme arrondie au quart d'heure supérieur, et non plus 3 h 30 fixes
    expect(c['window']()).toBe(Math.ceil((slots * (2 * half + 2) - 2) / 15) * 15);
  });

  it('le libellé de la durée ne laisse pas de code visible', () => {
    setup();
    const text = document.body.textContent ?? '';
    expect(text).not.toContain('windowTouched');
  });

  it("un petit format n'annonce plus 3 h 30 : durée proposée = durée du programme", () => {
    const c = setup();
    c['setFormat']('open-4');
    c['start'].set('09:45');
    expect(c['window']()).toBeLessThan(210);
    expect(c['programEnd']()).toBeLessThanOrEqual(9 * 60 + 45 + c['window']());
  });

  it('un choix manuel de la durée est gardé, et on peut revenir à la durée calculée', () => {
    const c = setup();
    c['setWindow'](240);
    expect(c['window']()).toBe(240);
    c['transition'].set(3);
    expect(c['window']()).toBe(240);
    c['resetWindow']();
    expect(c['window']()).toBe(c['spanRounded']());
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

  it('retient les équipes inscrites (pas les refusées) et remplit la liste', () => {
    const c = setup();
    c['setCalendarDate']('s1|open|5');
    c['setCategory']('OPEN_M');
    const cands = c['candidates']() as { team: { name: string }; registered: boolean }[];
    expect(cands.map((x) => `${x.team.name}${x.registered ? '*' : ''}`)).toEqual(['Bears*', 'Cubs*', 'Grizzlies']);
    expect([...c['chosen']()]).toEqual(['t1', 't2']);
    expect(c['format']().teams).toBe(4);
    const rows = c['teams']() as { name: string; club: string; clubCode: string; rank: string }[];
    expect(rows.slice(0, 2)).toMatchObject([{ name: 'Bears', club: 'Funky Five', clubCode: 'FFB' }, { name: 'Cubs' }]);
    expect(rows[2]!.name).toBe('');
    expect(rows.slice(0, 2).map((r) => r.rank)).toEqual(['4', '1']);
  });

  it('cocher une équipe de plus met à jour la liste et le format', () => {
    const c = setup();
    c['setCalendarDate']('s1|open|5');
    c['setCategory']('OPEN_M');
    c['toggle']('t3');
    expect(c['chosenCount']()).toBe(3);
    expect(c['format']().teams).toBe(3);
    expect((c['teams']() as { name: string }[]).map((r) => r.name)).toEqual(['Bears', 'Cubs', 'Grizzlies']);
    c['toggle']('t3');
    expect(c['chosenCount']()).toBe(2);
  });

  it('en féria, reprend les équipes inscrites avec leur catégorie jouée', () => {
    const c = setup();
    c['setCalendarDate']('s1|feria|3');
    expect((c['teams']() as { name: string; category: string }[])[0]).toMatchObject({ name: 'Amazones', category: 'OPEN_F' });
  });

  it('choisir une équipe dans une ligne remplit nom, club, code et rang ; une équipe déjà prise n\'est plus proposée ailleurs', () => {
    const c = setup();
    c['setCalendarDate']('s1|open|5');
    c['setCategory']('OPEN_M');
    c['pickTeam'](3, 't3');
    const rows = c['teams']() as { teamId: string; name: string; clubCode: string }[];
    expect(rows[3]).toMatchObject({ teamId: 't3', name: 'Grizzlies', clubCode: 'FFB' });
    expect(c['usedElsewhere']('t3', 0)).toBe(true);
    expect(c['usedElsewhere']('t3', 3)).toBe(false);
    expect([...c['chosen']()].sort()).toEqual(['t1', 't2', 't3']);
    c['pickTeam'](3, '');
    expect((c['teams']() as { name: string }[])[3]!.name).toBe('');
    expect(c['chosenCount']()).toBe(2);
  });

  it('modifier le nom à la main détache la ligne de l\'équipe de la base', () => {
    const c = setup();
    c['setCalendarDate']('s1|open|5');
    c['setCategory']('OPEN_M');
    c['editRowName'](0, 'Autre équipe');
    expect((c['teams']() as { teamId: string }[])[0]!.teamId).toBe('');
    expect(c['chosenCount']()).toBe(1);
  });
});

describe('équipes retenues par l\'administrateur', () => {
  it("ne propose que les équipes acceptées dès qu'il y en a, et exclut la liste d'attente", () => {
    const saved = registrations.map((r) => r.status);
    registrations[0]!.status = 'accepted';
    registrations[1]!.status = 'waiting';
    try {
      const c = setup();
      c['setCalendarDate']([...c['calendar']()].find((d: { label: string }) => d.label === 'D5').id);
      c['setCategory']('OPEN_M');
      const cands = c['candidates']() as { team: { name: string }; registered: boolean }[];
      expect(cands.filter((x) => x.registered).map((x) => x.team.name)).toEqual(['Bears']);
    } finally {
      registrations.forEach((r, i) => (r.status = saved[i]!));
    }
  });
});

describe("mention des équipes dans « Préparer le programme »", () => {
  it("distingue la liste d'attente et les refusées des équipes non inscrites", () => {
    const saved = registrations.map((r) => r.status);
    registrations[1]!.status = 'waiting';
    try {
      const c = setup();
      c['setCalendarDate']([...c['calendar']()].find((d: { label: string }) => d.label === 'D5').id);
      c['setCategory']('OPEN_M');
      const notes = Object.fromEntries((c['candidates']() as { team: { name: string }; note: string }[]).map((x) => [x.team.name, x.note]));
      expect(notes).toEqual({ Bears: ' · inscrite', Cubs: " · liste d'attente", Grizzlies: ' · refusée' });
    } finally {
      registrations.forEach((r, i) => (r.status = saved[i]!));
    }
  });
});

describe('heure de fin du tournoi', () => {
  it("ajoute la durée disponible à l'heure du premier match", () => {
    const c = setup() as unknown as Record<string, any>;
    c['start'].set('09:45');
    c['setWindow'](180);
    expect(c['endTime']()).toBe('12h45');
    c['setWindow'](255);
    expect(c['endTime']()).toBe('14h00');
  });
});
