import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { AccountService } from './account.service';
import { TournamentFile } from './tournament-file';

function render(extra: Record<string, unknown> = {}) {
  const t = { id: 'X', name: 'x', category: 'OPEN_M', date: '2026-12-13', half_day: 'morning', venue: null, max_teams: 8, registration_opens_at: null, registration_closes_at: '2026-12-01T00:00:00Z', published: true, closed_at: null, results_validated_at: null, season_dates: { kind: 'open', round_number: 5 }, clubs: { name: 'RC Test' }, ...extra };
  const acc = {
    tournaments: () => [t],
    publicTournaments: () => [{ id: 'X', live: null }],
    registrations: () => [
      { id: 'r1', tournament_id: 'X', team_id: 'A', category: 'OPEN_M', status: 'accepted' },
      { id: 'r2', tournament_id: 'X', team_id: 'B', category: 'OPEN_M', status: 'accepted' },
      { id: 'r3', tournament_id: 'X', team_id: 'C', category: 'OPEN_M', status: 'waiting' },
    ],
    sheets: () => [{ tournament_id: 'X', team_id: 'A', status: 'verified' }, { tournament_id: 'X', team_id: 'B', status: 'draft' }],
    teams: () => [],
    canEnter: () => true,
    canPrepare: () => true,
    isAdmin: () => true,
    roles: () => [],
    scorers: async () => [],
  };
  TestBed.configureTestingModule({ providers: [{ provide: AccountService, useValue: acc }] });
  const f = TestBed.createComponent(TournamentFile);
  f.componentRef.setInput('tournamentId', 'X');
  f.detectChanges();
  return (f.nativeElement as HTMLElement).textContent!;
}

describe('fiche tournoi', () => {
  it("affiche l'état unique et la liste de préparation d'après les données réelles", () => {
    const text = render();
    expect(text).toContain('Équipes retenues');
    expect(text).toContain('Club organisateur : RC Test');
    expect(text).toContain('Lieu à renseigner');
    expect(text).toContain('2 équipes retenues sur 3 inscriptions');
    expect(text).toContain('Feuilles : 1 reçue(s) sur 2, dont 1 vérifiée(s)');
    expect(text).toContain('Programme à créer');
    expect(text).toContain('Préparer le programme');
  });
});
