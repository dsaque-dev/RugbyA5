import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { AccountService, SUPABASE_CLIENT } from './account.service';
import { RegistrationsTab } from './registrations-tab';

const query: any = new Proxy({}, { get: (_t, p) => (p === 'then' ? (res: any) => res({ data: [], error: null }) : () => query) });
const client = {
  auth: { onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }), getSession: async () => ({ data: { session: null } }) },
  from: () => query,
  rpc: () => query,
};

describe("raccourci de l'accueil vers la feuille de match", () => {
  it("déplie la feuille de l'équipe demandée et consomme le raccourci", () => {
    TestBed.configureTestingModule({ providers: [{ provide: SUPABASE_CLIENT, useValue: client }] });
    const acc = TestBed.inject(AccountService);
    acc.teams.set([{ id: 'T1', name: 'Les Ours', category: 'OPEN_M', club: { id: 'c', code: 'C', name: 'Club' } }]);
    acc.tournaments.set([{ id: 'X', name: 'D5', category: 'OPEN_M', date: '2026-12-13', half_day: 'morning', season_dates: { kind: 'open', round_number: 5 }, clubs: null } as never]);
    acc.registrations.set([{ id: 'R1', tournament_id: 'X', team_id: 'T1', category: 'OPEN_M', status: 'registered', registered_at: '2026-12-01T10:00:00Z' }]);
    acc.jump.set({ tab: 'inscriptions', tournamentId: 'X', teamId: 'T1' });
    const f = TestBed.createComponent(RegistrationsTab);
    f.detectChanges();
    expect((f.componentInstance as any).openSheet()).toBe('R1');
    expect(acc.jump()).toBeNull();
  });
});
