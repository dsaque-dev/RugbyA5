import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { AccountService } from './account.service';
import { SheetEditor } from './sheet-editor';

const person = (id: string, kind: string, last: string, licence: string) => ({ id, team_id: 'T1', kind, last_name: last, first_name: 'A', licence, minor: false, trained: kind === 'referee', qualification: kind === 'coach' ? 'D' : '' });

function setup(roster = [person('p1', 'player', 'Durand', '2001052123456'), person('p2', 'player', 'Martin', '1999112123456'), person('r1', 'referee', 'Arb', 'PASS RUGBY1'), person('c1', 'coach', 'Coach', '1980011123456')]) {
  const calls: string[] = [];
  const acc = {
    teams: () => [{ id: 'T1', name: 'Ours', category: 'OPEN_M', club: { id: 'c', code: 'C', name: 'Club' } }],
    tournaments: () => [{ id: 'X', date: '2026-12-13', half_day: 'morning', category: 'OPEN_M', season_dates: { kind: 'open', round_number: 5 }, clubs: null }],
    sheets: () => [],
    roster: () => roster,
    saveToRoster: async () => { calls.push('remember'); return null; },
    removeFromRoster: async (id: string) => { calls.push(`forget:${id}`); return null; },
  };
  TestBed.configureTestingModule({ providers: [{ provide: AccountService, useValue: acc }] });
  const f = TestBed.createComponent(SheetEditor);
  f.componentRef.setInput('tournamentId', 'X');
  f.componentRef.setInput('teamId', 'T1');
  f.componentRef.setInput('category', 'OPEN_M');
  f.detectChanges();
  return { f, calls, c: f.componentInstance as any };
}

describe("effectif sur la feuille", () => {
  it("affiche l'effectif à cocher et remplit la feuille", () => {
    const { f, c } = setup();
    const text = (f.nativeElement as HTMLElement).textContent!;
    expect(text).toContain('Effectif de l\'équipe');
    expect(text).toContain('Durand');
    c.tick(c.players()[0]);
    expect(c.data().players.map((p: { last_name: string }) => p.last_name)).toEqual(['Durand']);
    expect(c.onSheet(c.players()[0])).toBe(true);
    c.tick(c.players()[0]);
    expect(c.onSheet(c.players()[0])).toBe(false);
  });

  it("choisit l'arbitre et l'entraîneur dans l'effectif", () => {
    const { c } = setup();
    c.chooseReferee({ target: { value: 'r1' } });
    c.chooseCoach({ target: { value: 'c1' } });
    expect(c.data().referees[0].last_name).toBe('Arb');
    expect(c.data().coach).toMatchObject({ last_name: 'Coach', qualification: 'D' });
  });

  it("propose de garder les nouvelles personnes et retire de l'effectif", async () => {
    const { c, calls } = setup();
    expect(c.newPeople()).toBe(0);
    c.editPlayer(0, 'last_name', 'Nouveau');
    expect(c.newPeople()).toBe(1);
    await c.remember();
    await c.forget(c.players()[0]);
    expect(calls).toEqual(['remember', 'forget:p1']);
  });

  it("sans effectif, explique comment le constituer", () => {
    const { f } = setup([]);
    expect((f.nativeElement as HTMLElement).textContent).toContain("L'effectif de l'équipe est vide");
  });
});
