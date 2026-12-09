import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { FieldMode } from './field-mode';
import { TournamentService } from './tournament.service';

function setup() {
  const calls: unknown[][] = [];
  const state = { matches: [
    { id: 'M1', slot: 0, field: 1, stage: 'pool', startMinutes: 540, status: 'ready', homeId: 'A', awayId: 'B', refereeIds: ['C'], signatures: {} },
    { id: 'M2', slot: 1, field: 1, stage: 'pool', startMinutes: 550, status: 'ready', homeId: 'C', awayId: 'D', refereeIds: [], signatures: {} },
  ] };
  const svc = {
    state: () => state,
    teamName: () => (id?: string) => (id ? `Équipe ${id}` : '?'),
    enterScore: async (...a: unknown[]) => { calls.push(['score', ...a]); },
    declareForfeit: async (...a: unknown[]) => { calls.push(['forfait', ...a]); },
    suddenDeath: async () => undefined,
    sign: async () => null,
  };
  TestBed.configureTestingModule({ providers: [{ provide: TournamentService, useValue: svc }] });
  const f = TestBed.createComponent(FieldMode);
  f.detectChanges();
  return { f, calls, c: f.componentInstance as any };
}

describe('mode terrain', () => {
  it('compte les essais au +1 et valide le score du match en cours', async () => {
    const { f, calls, c } = setup();
    expect((f.nativeElement as HTMLElement).textContent).toContain('Équipe A');
    c.addHome(1);
    c.addHome(1);
    c.addAway(1);
    c.addAway(-1);
    c.addAway(-1);
    expect([c.homeTries(), c.awayTries()]).toEqual([2, 0]);
    await c.validate(c.current());
    expect(calls).toEqual([['score', 'M1', 2, 0]]);
  });

  it('annonce le match suivant du terrain', () => {
    const { f } = setup();
    expect((f.nativeElement as HTMLElement).textContent).toContain('Ensuite : Équipe C contre Équipe D');
  });
});
