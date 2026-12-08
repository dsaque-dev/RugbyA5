import { describe, expect, it } from 'vitest';
import { liveSummary, sheetsToFill, upcomingTournaments } from './home';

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

describe('scores en direct', () => {
  const names: Record<string, string> = { a: 'Les Tuches', b: 'Funky Five Bears', c: 'Racing', d: 'VRAC' };
  const nameOf = (id?: string) => (id ? names[id]! : '?');
  const time = (m: number) => `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`;
  const matches = [
    { slot: 0, field: 1, startMinutes: 810, status: 'played', homeId: 'a', awayId: 'b', homeScore: 4, awayScore: 1 },
    { slot: 1, field: 1, startMinutes: 824, status: 'played', homeId: 'c', awayId: 'd', forfeit: 'away' },
    { slot: 2, field: 1, startMinutes: 838, status: 'ready', homeId: 'a', awayId: 'c' },
    { slot: 2, field: 2, startMinutes: 838, status: 'ready', homeId: 'b', awayId: 'd' },
    { slot: 3, field: 1, startMinutes: 852, status: 'waiting' },
  ];
  it('derniers résultats (récents d\'abord, forfait signalé) et deux prochains matchs', () => {
    expect(liveSummary(matches, nameOf, time)).toEqual({
      results: ['Racing forfait VRAC', 'Les Tuches 4 - 1 Funky Five Bears'],
      next: ['13h58 T1 · Les Tuches contre Racing', '13h58 T2 · Funky Five Bears contre VRAC'],
    });
  });
  it('rien à montrer avant le premier match', () => {
    expect(liveSummary([], nameOf, time)).toEqual({ results: [], next: [] });
  });
});
