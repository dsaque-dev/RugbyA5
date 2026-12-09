import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { AccountService } from './account.service';
import { SheetEditor } from './sheet-editor';

const sig = { strokes: [[[1, 1], [5, 9], [10, 3], [20, 8], [30, 2]]], width: 320, height: 140 };

function setup() {
  const saved: { status: string; signed: boolean }[] = [];
  const acc = {
    teams: () => [{ id: 'T1', name: 'Ours', category: 'OPEN_M', club: { id: 'c', code: 'C', name: 'Club' } }],
    tournaments: () => [{ id: 'X', date: '2026-12-13', half_day: 'morning', category: 'OPEN_M', season_dates: { kind: 'open', round_number: 5 }, clubs: null }],
    sheets: () => [],
    roster: () => [],
    saveSheet: async (_t: string, _team: string, _d: unknown, status: string, signature?: unknown) => {
      saved.push({ status, signed: !!signature });
      return null;
    },
  };
  TestBed.configureTestingModule({ providers: [{ provide: AccountService, useValue: acc }] });
  const f = TestBed.createComponent(SheetEditor);
  f.componentRef.setInput('tournamentId', 'X');
  f.componentRef.setInput('teamId', 'T1');
  f.componentRef.setInput('category', 'OPEN_M');
  f.detectChanges();
  return { f, saved, c: f.componentInstance as any };
}

describe('signer et envoyer la feuille', () => {
  it('une seule signature enregistre la feuille signée et la marque envoyée', async () => {
    const { f, saved, c } = setup();
    expect((f.nativeElement as HTMLElement).textContent).toContain('Signer et envoyer au club organisateur');
    c.signAndSend();
    await c.sign(sig);
    expect(saved).toEqual([{ status: 'submitted', signed: true }]);
  });

  it("« Signer la feuille » seule ne l'envoie pas, et annuler remet à zéro", async () => {
    const { saved, c } = setup();
    c.signAndSend();
    c.cancelSigning();
    await c.sign(sig);
    expect(saved).toEqual([{ status: 'draft', signed: true }]);
  });
});
