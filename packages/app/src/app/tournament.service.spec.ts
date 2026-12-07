import { describe, expect, it } from 'vitest';
import { projectTournament } from '@rugby-a5/tournament';
import { toSetup } from './tournament.service';
import { FORMATS, programFor } from './formats';

describe('formats', () => {
  it('chaque format du catalogue produit un programme du bon nombre d\'équipes', () => {
    for (const f of FORMATS) {
      const p = programFor(f.key);
      expect(p.pools.reduce((n, x) => n + x.size, 0), f.key).toBe(f.teams);
    }
  });

  it('configuration enregistrée : le tournoi se projette sans erreur', () => {
    const setup = toSetup({
      id: 'x', name: 'Test', date: '2026-12-06', formatKey: 'open-4',
      assignment: { 'A.1': 't1', 'A.2': 't2', 'A.3': 't3', 'A.4': 't4' },
      teams: ['t1', 't2', 't3', 't4'].map((id) => ({ id, name: id })),
      halfMinutes: 7, transitionMinutes: 2, startMinutes: 585, seed: 1, createdAt: 'x',
    });
    const state = projectTournament(setup, []);
    expect(state.matches).toHaveLength(8);
    expect(state.matches[0]).toMatchObject({ status: 'ready', startMinutes: 585 });
  });
});
