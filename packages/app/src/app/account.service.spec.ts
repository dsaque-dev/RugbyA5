import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { AccountService, SUPABASE_CLIENT } from './account.service';

function fakeClient(insertError: { code?: string; message: string } | null) {
  const inserted: unknown[] = [];
  const empty = { data: [], error: null, order: () => empty, limit: () => empty, eq: () => empty, then: undefined };
  const client = {
    auth: { onAuthStateChange: () => ({}), signInWithOtp: async () => ({ error: null }), signOut: async () => ({}) },
    from: () => ({
      select: () => empty,
      insert: async (row: unknown) => (inserted.push(row), { error: insertError }),
    }),
  };
  return { client, inserted };
}

function service(insertError: { code?: string; message: string } | null = null) {
  const { client, inserted } = fakeClient(insertError);
  TestBed.configureTestingModule({ providers: [{ provide: SUPABASE_CLIENT, useValue: client }] });
  return { svc: TestBed.inject(AccountService), inserted };
}

describe('AccountService', () => {
  it('refuse un code club inconnu sans appeler la base', async () => {
    const { svc, inserted } = service();
    expect(await svc.addTeam('XYZ', 'Les Ours', 'OPEN_M')).toContain('Code club inconnu');
    expect(inserted).toHaveLength(0);
  });

  it('crée l\'équipe pour le club dont le code correspond, sans tenir compte de la casse', async () => {
    const { svc, inserted } = service();
    svc.clubs.set([{ id: 'c1', code: 'FFB', name: 'Funky Five' }]);
    expect(await svc.addTeam(' ffb ', ' Funky Five Bears ', 'OPEN_M')).toBeNull();
    expect(inserted).toEqual([{ club_id: 'c1', name: 'Funky Five Bears', category: 'OPEN_M' }]);
  });

  it('explique un doublon de nom dans une catégorie', async () => {
    const { svc } = service({ code: '23505', message: 'dup' });
    svc.clubs.set([{ id: 'c1', code: 'FFB', name: 'Funky Five' }]);
    expect(await svc.addTeam('FFB', 'Bears', 'OPEN_M')).toContain('déjà une équipe');
  });

  it('n\'est pas connecté au départ', () => {
    const { svc } = service();
    expect(svc.signedIn()).toBe(false);
  });

  it('explique un code club déjà pris à la modification', async () => {
    const { client } = fakeClient(null);
    const { svc } = (() => {
      TestBed.resetTestingModule();
      const failing = { ...client, from: () => ({ select: client.from().select, update: () => ({ eq: async () => ({ error: { code: '23505', message: 'dup' } }) }) }) };
      TestBed.configureTestingModule({ providers: [{ provide: SUPABASE_CLIENT, useValue: failing }] });
      return { svc: TestBed.inject(AccountService) };
    })();
    expect(await svc.updateClub('c1', '4568R', 'Antony')).toContain('existe déjà');
  });
});
