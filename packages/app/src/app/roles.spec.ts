import { describe, expect, it } from 'vitest';
import { cacheRoles, cachedRoles, canRunTournaments, clearCachedRoles, roleLabels } from './roles';

describe('rôles affichés dans Mon compte', () => {
  it('sans rôle : utilisateur connecté', () => {
    expect(roleLabels([], 0)).toEqual(['Utilisateur connecté']);
  });
  it('cumule administrateur, organisateur, table de marque et responsable d\'équipe', () => {
    const roles = [
      { role: 'admin', tournament_id: null },
      { role: 'organizer', tournament_id: 't1' },
      { role: 'organizer', tournament_id: 't2' },
      { role: 'scorer', tournament_id: 't3' },
    ];
    expect(roleLabels(roles, 1)).toEqual([
      'Administrateur de la ligue',
      'Club organisateur (2 tournois)',
      'Table de marque (1 tournoi)',
      "Responsable d'équipe (1 équipe)",
    ]);
  });
});

describe('représentant de club', () => {
  it('est affiché avec le nombre de clubs', () => {
    expect(roleLabels([], 0, 2)).toEqual(['Représentant de club (2 clubs)']);
    expect(roleLabels([{ role: 'admin', tournament_id: null }], 54, 1)).toEqual(['Administrateur de la ligue', 'Représentant de club (1 club)', "Responsable d'équipe (54 équipes)"]);
  });
});

describe('accès à la gestion des tournois', () => {
  it('connecté et administrateur, organisateur ou table de marque', () => {
    expect(canRunTournaments(true, [{ role: 'admin', tournament_id: null }])).toBe(true);
    expect(canRunTournaments(true, [{ role: 'organizer', tournament_id: 't1' }])).toBe(true);
    expect(canRunTournaments(true, [{ role: 'scorer', tournament_id: 't1' }])).toBe(true);
  });

  it('refuse un visiteur, et un compte sans rôle (responsable d\'équipe, représentant de club)', () => {
    expect(canRunTournaments(false, [{ role: 'admin', tournament_id: null }])).toBe(false);
    expect(canRunTournaments(true, [])).toBe(false);
  });

  it('garde les rôles pour le même utilisateur seulement, sans réseau', () => {
    const data = new Map<string, string>();
    const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) };
    cacheRoles(storage, 'u1', [{ role: 'admin', tournament_id: null }]);
    expect(cachedRoles(storage, 'u1')).toEqual([{ role: 'admin', tournament_id: null }]);
    expect(cachedRoles(storage, 'u2')).toEqual([]);
    clearCachedRoles(storage);
    expect(cachedRoles(storage, 'u1')).toEqual([]);
    data.set('rugby-a5.roles', 'pas du json');
    expect(cachedRoles(storage, 'u1')).toEqual([]);
  });
});
