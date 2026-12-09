import { describe, expect, it } from 'vitest';
import { PHASE_LABEL, tournamentPhase, type PhaseInput } from './tournament-phase';

const base: PhaseInput = { hasClub: true, registration_opens_at: null, registration_closes_at: null, keptTeams: 0, hasProgram: false, date: '2026-12-13', closedAt: null };
const now = new Date('2026-12-09T10:00:00Z');
const phase = (x: Partial<PhaseInput>, today = '2026-12-09') => tournamentPhase({ ...base, ...x }, today, now);

describe('état unique du tournoi', () => {
  it('suit la vie du tournoi', () => {
    expect(phase({ hasClub: false })).toBe('to_assign');
    expect(phase({})).toBe('assigned');
    expect(phase({ registration_opens_at: '2026-12-01T00:00:00Z', registration_closes_at: '2026-12-10T22:59:00Z' })).toBe('registration_open');
    expect(phase({ registration_opens_at: '2026-12-01T00:00:00Z', registration_closes_at: '2026-12-08T22:59:00Z' })).toBe('registration_closed');
    expect(phase({ registration_closes_at: '2026-12-08T22:59:00Z', keptTeams: 8 })).toBe('teams_selected');
    expect(phase({ hasProgram: true, keptTeams: 8 })).toBe('program_ready');
    expect(phase({ hasProgram: true }, '2026-12-13')).toBe('running');
    expect(phase({ hasProgram: true }, '2026-12-14')).toBe('to_close');
    expect(phase({ hasProgram: true, closedAt: '2026-12-13T18:00:00Z' }, '2026-12-13')).toBe('done');
  });

  it("avant l'ouverture des inscriptions, le tournoi attribué reste « Attribué »", () => {
    expect(phase({ registration_opens_at: '2026-12-20T00:00:00Z', registration_closes_at: '2026-12-30T00:00:00Z' })).toBe('assigned');
  });

  it('chaque état a un libellé', () => {
    expect(Object.keys(PHASE_LABEL)).toHaveLength(9);
  });
});
