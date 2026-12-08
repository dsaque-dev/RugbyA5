import { describe, expect, it } from 'vitest';
import { roleLabels } from './roles';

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
