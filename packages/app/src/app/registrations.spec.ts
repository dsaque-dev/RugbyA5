import { describe, expect, it } from 'vitest';
import { registrationOpen } from './account.service';
import { fromLocalInput, toLocalInput } from './tournament-label';

const now = new Date('2026-12-10T12:00:00Z');

describe('période d\'inscription', () => {
  it('est ouverte entre l\'ouverture et la clôture', () => {
    expect(registrationOpen({ registration_opens_at: '2026-12-01T00:00:00Z', registration_closes_at: '2026-12-11T00:00:00Z' }, now)).toBe(true);
  });
  it('sans ouverture, elle est ouverte jusqu\'à la clôture', () => {
    expect(registrationOpen({ registration_opens_at: null, registration_closes_at: '2026-12-11T00:00:00Z' }, now)).toBe(true);
  });
  it('est fermée avant l\'ouverture, après la clôture, ou sans clôture', () => {
    expect(registrationOpen({ registration_opens_at: '2026-12-11T00:00:00Z', registration_closes_at: '2026-12-12T00:00:00Z' }, now)).toBe(false);
    expect(registrationOpen({ registration_opens_at: null, registration_closes_at: '2026-12-09T00:00:00Z' }, now)).toBe(false);
    expect(registrationOpen({ registration_opens_at: null, registration_closes_at: null }, now)).toBe(false);
  });
  it('convertit les horaires du champ datetime-local sans les décaler', () => {
    expect(fromLocalInput('')).toBeNull();
    expect(toLocalInput(null)).toBe('');
    expect(toLocalInput(fromLocalInput('2026-12-10T20:30'))).toBe('2026-12-10T20:30');
  });
});
