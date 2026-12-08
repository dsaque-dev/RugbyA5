import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { AccountService } from './account.service';
import { SheetsOrganizer } from './sheets-organizer';

const club = { id: 'c1', code: 'FFB', name: 'Funky Five' };
const tournaments = [{ id: 'T1', category: 'MIXTE', date: '2026-12-13', half_day: 'morning', season_dates: { kind: 'open', round_number: 5 } }];
const teams = [
  { id: 'a', name: 'Bears', category: 'MIXTE', club },
  { id: 'b', name: 'Cubs', category: 'MIXTE', club },
];
const registrations = [
  { id: 'r1', tournament_id: 'T1', team_id: 'a', category: 'MIXTE', status: 'registered' },
  { id: 'r2', tournament_id: 'T1', team_id: 'b', category: 'MIXTE', status: 'declined' },
];
const sheets = [{ id: 's1', tournament_id: 'T1', team_id: 'a', status: 'submitted', verified_at: null, players: [{ last_name: 'A', first_name: 'B', licence: '1123456789012', captain: true }], referees: [], coach: { last_name: '', first_name: '', licence: '', qualification: '' } }];

describe('feuilles de match : vue de l\'organisateur', () => {
  it('liste les équipes inscrites avec le statut de leur feuille et les alertes', () => {
    TestBed.configureTestingModule({ providers: [{ provide: AccountService, useValue: { tournaments: () => tournaments, registrations: () => registrations, teams: () => teams, sheets: () => sheets } }] });
    const c = TestBed.createComponent(SheetsOrganizer).componentInstance as unknown as Record<string, any>;
    const groups = c['groups']();
    expect(groups).toHaveLength(1);
    expect(groups[0].rows).toHaveLength(1); // l'inscription refusée est exclue
    expect(groups[0].rows[0]).toMatchObject({ team: 'Bears', status: 'Envoyée', count: 1 });
    expect(groups[0].rows[0].warnings).toBeGreaterThan(0); // mixte sans deux joueuses, arbitres et entraîneur manquants
  });

  it('une équipe sans feuille est « non commencée »', () => {
    TestBed.configureTestingModule({ providers: [{ provide: AccountService, useValue: { tournaments: () => tournaments, registrations: () => registrations, teams: () => teams, sheets: () => [] } }] });
    const c = TestBed.createComponent(SheetsOrganizer).componentInstance as unknown as Record<string, any>;
    expect(c['groups']()[0].rows[0]).toMatchObject({ status: 'Non commencée', count: 0, warnings: 0 });
  });
});
