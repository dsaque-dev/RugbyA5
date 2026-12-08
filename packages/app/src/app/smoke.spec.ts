import { TestBed } from '@angular/core/testing';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { SUPABASE_CLIENT } from './account.service';
import { App } from './app';

const chain: any = new Proxy(function () {}, {
  get: (_t, p) => (p === 'then' ? undefined : chain),
  apply: () => chain,
});
const today = new Date().toISOString().slice(0, 10);
const rows = [
  { id: 't1', name: 'D5 Open masculin', category: 'OPEN_M', date: today, half_day: 'afternoon', venue: 'Stade X', live: 'open-8-1t', season_dates: { kind: 'open', round_number: 5 }, clubs: { name: 'Racing 92' } },
  { id: 't2', name: 'F3', category: null, date: '2026-12-20', half_day: 'morning', venue: null, live: null, season_dates: { kind: 'feria', round_number: 3 }, clubs: null },
];
let table = '';
const query: any = new Proxy({}, { get: (_t, p) => (p === 'then' ? (res: any) => res({ data: table === 'tournaments' ? rows : [], error: null }) : () => query) });
const client = {
  auth: { onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }), getSession: async () => ({ data: { session: null } }) },
  from: (t: string) => { table = t; return query; },
  rpc: () => query,
};

describe('démarrage', () => {
  beforeEach(() => {
    (globalThis as { indexedDB: unknown }).indexedDB = new IDBFactory();
  });

  it("l'application s'affiche sans erreur (accueil, tournois, classement, connexion)", async () => {
    TestBed.configureTestingModule({ providers: [{ provide: SUPABASE_CLIENT, useValue: client }] });
    const f = TestBed.createComponent(App);
    f.detectChanges();
    await f.whenStable();
    const el = f.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Rugby à 5');
    (el.querySelector('.home')?.textContent ?? '').includes('En direct');
    for (const label of ['Tournois', 'Classement', 'Connexion']) {
      [...el.querySelectorAll('nav button')].find((b) => b.textContent?.trim() === label)?.dispatchEvent(new Event('click'));
      f.detectChanges();
      await f.whenStable();
      expect(el.querySelector('main')?.textContent?.length).toBeGreaterThan(5);
    }
  });
});
