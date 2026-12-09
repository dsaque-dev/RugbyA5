import type { MatchState } from '@rugby-a5/tournament';
import { describe, expect, it } from 'vitest';
import { fieldNumbers, fieldQueue, nextSignRole } from './field-queue';

const match = (id: string, slot: number, field: number, extra: Partial<MatchState> = {}): MatchState => ({
  id, slot, field, stage: 'pool', startMinutes: 540 + slot * 10, status: 'ready', homeId: 'A', awayId: 'B', refereeIds: [], signatures: {}, ...extra,
});

describe('file d\'un terrain', () => {
  const ms = [
    match('M3', 2, 1),
    match('M1', 0, 1, { status: 'played', homeScore: 2, awayScore: 1, signatures: { home: 'valid', away: 'valid', referee: 'valid' } }),
    match('M2', 1, 1, { status: 'played', homeScore: 1, awayScore: 0, signatures: { home: 'valid' } }),
    match('M4', 0, 2),
    match('M5', 3, 1, { status: 'waiting', homeId: undefined }),
  ];

  it('liste les terrains', () => {
    expect(fieldNumbers(ms)).toEqual([1, 2]);
  });

  it('garde à l\'écran le match à signer, puis passe au suivant une fois signé', () => {
    expect(fieldQueue(ms, 1).map((m) => m.id)).toEqual(['M2', 'M3']);
    expect(fieldQueue(ms, 2).map((m) => m.id)).toEqual(['M4']);
  });

  it('un match aux signatures reportées ou perdu par forfait ne bloque pas le terrain', () => {
    expect(fieldQueue(ms, 1, new Set(['M2'])).map((m) => m.id)).toEqual(['M3']);
    const forfeit = [match('F', 0, 1, { status: 'played', forfeit: 'home', signatures: {} }), match('N', 1, 1)];
    expect(fieldQueue(forfeit, 1).map((m) => m.id)).toEqual(['N']);
  });

  it('demande les capitaines puis un arbitre, et s\'arrête quand un seul arbitre a signé', () => {
    expect(nextSignRole(ms[2]!)).toBe('away');
    expect(nextSignRole(match('X', 0, 1, { signatures: { home: 'valid', away: 'valid' } }))).toBe('referee');
    expect(nextSignRole(match('Y', 0, 1, { signatures: { home: 'valid', away: 'valid', referee2: 'valid' } }))).toBeUndefined();
  });
});
