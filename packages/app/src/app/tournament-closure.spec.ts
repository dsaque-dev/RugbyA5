import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { AccountService } from './account.service';
import { TournamentClosure } from './tournament-closure';
import { TournamentService } from './tournament.service';

function setup(row: { closed_at: string | null; results_validated_at: string | null }, complete: boolean, admin = false) {
  const calls: string[] = [];
  const acc = {
    isAdmin: () => admin,
    canPrepare: () => true,
    tournaments: () => [{ id: 'DB1', ...row }],
    closeTournament: async () => { calls.push('close'); return null; },
    reopenTournament: async () => { calls.push('reopen'); return null; },
    validateResults: async () => { calls.push('validate'); return null; },
  };
  const svc = {
    current: () => ({ dbTournamentId: 'DB1', category: 'OPEN_M', formatKey: 'open-4' }),
    state: () => ({ matches: [{ status: complete ? 'played' : 'waiting' }] }),
  };
  TestBed.configureTestingModule({ providers: [{ provide: AccountService, useValue: acc }, { provide: TournamentService, useValue: svc }] });
  const f = TestBed.createComponent(TournamentClosure);
  f.detectChanges();
  return { text: () => (f.nativeElement as HTMLElement).textContent ?? '', calls };
}

describe('clôture du tournoi', () => {
  it("propose de clôturer quand tous les matchs sont joués", () => {
    expect(setup({ closed_at: null, results_validated_at: null }, true).text()).toContain('Clôturer le tournoi');
  });
  it("explique qu'il faut jouer tous les matchs", () => {
    expect(setup({ closed_at: null, results_validated_at: null }, false).text()).toContain('quand tous les matchs seront joués');
  });
  it("attend la validation de l'administrateur après la clôture, avec possibilité de rouvrir", () => {
    const t = setup({ closed_at: '2026-12-13T16:00:00Z', results_validated_at: null }, true).text();
    expect(t).toContain('en attente de validation');
    expect(t).toContain('Rouvrir');
  });
  it('affiche la validation', () => {
    expect(setup({ closed_at: '2026-12-13T16:00:00Z', results_validated_at: '2026-12-14T09:00:00Z' }, true).text()).toContain('Résultats validés');
  });
});
