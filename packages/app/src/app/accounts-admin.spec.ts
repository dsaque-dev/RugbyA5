import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { SUPABASE_CLIENT } from './account.service';
import { AccountsAdmin } from './accounts-admin';

const accounts = [
  { id: 'u1', email: 'chef@ligue.fr', display_name: 'Chef', created_at: '2026-12-01T10:00:00Z', last_sign_in_at: '2026-12-08T10:00:00Z' },
  { id: 'u2', email: 'nouveau@club.fr', display_name: '', created_at: '2026-12-09T10:00:00Z', last_sign_in_at: null },
];
const roles = [{ user_id: 'u1', role: 'admin', tournament_id: null }];

function client() {
  const query: any = new Proxy({}, { get: (_t, p) => (p === 'then' ? (res: any) => res({ data: roles, error: null }) : () => query) });
  return {
    auth: { onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }), getSession: async () => ({ data: { session: null } }) },
    from: () => query,
    rpc: async (fn: string) => (fn === 'admin_accounts' ? { data: accounts, error: null } : { data: null, error: null }),
  };
}

async function setup() {
  TestBed.configureTestingModule({ providers: [{ provide: SUPABASE_CLIENT, useValue: client() }] });
  const f = TestBed.createComponent(AccountsAdmin);
  f.detectChanges();
  await new Promise((r) => setTimeout(r, 20));
  f.detectChanges();
  return f;
}

describe('page Comptes', () => {
  it('liste les comptes avec leur rôle et leur dernière connexion', async () => {
    const f = await setup();
    const text = (f.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Chef');
    expect(text).toContain('Administrateur');
    expect(text).toContain('nouveau@club.fr');
    expect(text).toContain('jamais connecté');
    expect(text).toContain('2 compte(s)');
  });

  it('filtre par nom ou e-mail', async () => {
    const f = await setup();
    (f.componentInstance as any).search.set('nouveau');
    f.detectChanges();
    expect((f.nativeElement as HTMLElement).textContent).toContain('1 compte(s)');
  });
});
