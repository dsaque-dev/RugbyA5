import { describe, expect, it } from 'vitest';
import { registrationWindow } from './tournament-label';

describe("période d'inscription en lot", () => {
  const now = new Date('2026-12-09T10:00:00');
  it("ferme 7 jours avant le tournoi à 23 h 59", () => {
    const w = registrationWindow('2026-12-20', 7, now);
    expect(w.opens).toBe(now.toISOString());
    expect(new Date(w.closes!).getFullYear()).toBe(2026);
    const c = new Date(w.closes!);
    expect([c.getMonth() + 1, c.getDate(), c.getHours(), c.getMinutes()]).toEqual([12, 13, 23, 59]);
  });
  it('renvoie null quand la clôture est déjà passée', () => {
    expect(registrationWindow('2026-12-13', 7, now).closes).toBeNull();
  });
});
