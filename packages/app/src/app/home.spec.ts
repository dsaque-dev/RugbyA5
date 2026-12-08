import { describe, expect, it } from 'vitest';
import { sheetsToFill, upcomingTournaments } from './home';

describe('accueil', () => {
  it('tournois des 7 prochains jours, du plus proche au plus lointain', () => {
    const list = [{ date: '2026-12-20' }, { date: '2026-12-13' }, { date: '2026-12-07' }, { date: '2026-12-15' }];
    expect(upcomingTournaments(list, '2026-12-08').map((t) => t.date)).toEqual(['2026-12-13', '2026-12-15']);
  });

  it('feuilles à remplir : équipe du responsable, inscrite, tournoi à venir, feuille absente ou en brouillon', () => {
    const args = {
      userId: 'u1',
      teams: [{ id: 'a', name: 'Bears', managerId: 'u1' }, { id: 'b', name: 'Autres', managerId: 'u2' }, { id: 'c', name: 'Cubs', managerId: 'u1' }],
      registrations: [
        { tournament_id: 't1', team_id: 'a', status: 'registered' },
        { tournament_id: 't1', team_id: 'b', status: 'registered' },
        { tournament_id: 't1', team_id: 'c', status: 'registered' },
        { tournament_id: 't2', team_id: 'a', status: 'registered' },
        { tournament_id: 't3', team_id: 'a', status: 'cancelled' },
      ],
      sheets: [{ tournament_id: 't1', team_id: 'c', status: 'submitted' }],
      tournaments: [{ id: 't1', date: '2026-12-13' }, { id: 't2', date: '2026-11-01' }, { id: 't3', date: '2026-12-20' }],
      today: '2026-12-08',
    };
    expect(sheetsToFill(args)).toEqual([{ tournamentId: 't1', teamId: 'a', teamName: 'Bears', date: '2026-12-13' }]);
    expect(sheetsToFill({ ...args, userId: null })).toEqual([]);
  });
});
