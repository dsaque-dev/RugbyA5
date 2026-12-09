import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { FieldMode } from './field-mode';
import { TournamentService } from './tournament.service';

function setup(only?: unknown[]) {
  const calls: unknown[][] = [];
  const state = { matches: [
    { id: 'M1', slot: 0, field: 1, stage: 'pool', startMinutes: 540, status: 'ready', homeId: 'A', awayId: 'B', refereeIds: ['C'], signatures: {} },
    { id: 'M3', slot: 2, field: 2, stage: 'pool', startMinutes: 540, status: 'ready', homeId: 'E', awayId: 'F', refereeIds: [], signatures: {} },
    { id: 'M4', slot: 3, field: 2, stage: 'placement', startMinutes: 600, status: 'waiting', refereeIds: [], signatures: {} },
    { id: 'M2', slot: 1, field: 1, stage: 'pool', startMinutes: 550, status: 'ready', homeId: 'C', awayId: 'D', refereeIds: [], signatures: {} },
  ] };
  if (only) state.matches = only as typeof state.matches;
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
  it("demande confirmation avant un forfait", async () => {
    const { calls, c } = setup();
    c.dialog.ask = async () => false;
    await c.forfeit(c.current(), 'home');
    expect(calls).toEqual([]);
    c.dialog.ask = async () => true;
    await c.forfeit(c.current(), 'home');
    expect(calls).toEqual([['forfait', 'M1', 'home']]);
  });

  it("annonce l'attente des autres matchs plutôt qu'un terrain terminé", () => {
    const { f, c } = setup([
      { id: 'M9', slot: 3, field: 1, stage: 'placement', startMinutes: 924, status: 'waiting', refereeIds: [], signatures: {} },
    ]);
    expect(c.current()).toBeUndefined();
    expect(c.waiting().id).toBe('M9');
    const text = (f.nativeElement as HTMLElement).textContent!;
    expect(text).toContain('en attente des résultats');
    expect(text).toContain('15h24');
    expect(text).not.toContain('plus aucun match');
  });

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
