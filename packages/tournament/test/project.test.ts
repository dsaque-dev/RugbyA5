import { describe, expect, it } from 'vitest';
import { FERIA_RULES, OPEN_RULES, findTemplate, positions, type CategoryCode } from '@rugby-a5/rules';
import { nextMatches, projectTournament, type TeamInfo, type TournamentEvent, type TournamentSetup } from '../src/index.js';

let seq = 0;
const score = (matchId: string, home: number, away: number): TournamentEvent => ({
  id: `e${++seq}`, at: '2026-12-06T09:50:00Z', type: 'score_entered', matchId, home, away,
});

function setupOf(key: string, rules = OPEN_RULES, categories: Partial<Record<string, CategoryCode>> = {}): TournamentSetup {
  const program = findTemplate(key)!.program;
  const places = positions(program);
  const teams: TeamInfo[] = places.map((p) => ({ id: `t-${p}`, name: p, ...(categories[p] ? { category: categories[p]! } : {}) }));
  return {
    program,
    assignment: Object.fromEntries(places.map((p) => [p, `t-${p}`])),
    teams, rules, halfMinutes: 7, transitionMinutes: 2, startMinutes: 9 * 60 + 45,
  };
}

describe('suivi de tournoi : open 4 équipes', () => {
  const setup = setupOf('open-4');

  it('au départ : poule jouable, classement et finales en attente', () => {
    const s = projectTournament(setup, []);
    expect(s.matches).toHaveLength(8);
    expect(s.matches[0]).toMatchObject({ id: 'M1', status: 'ready', homeId: 't-A.1', awayId: 't-A.2', startMinutes: 585 });
    expect(s.matches[0]!.refereeIds).toEqual(['t-A.4']);
    expect(s.matches[6]).toMatchObject({ id: 'M7', status: 'waiting' });
    expect(nextMatches(s).map((m) => m.id)).toEqual(['M1']);
  });

  it('horaires : créneau de 2 x 7 min + 2 min de transition', () => {
    const s = projectTournament(setup, []);
    expect(s.matches[1]!.startMinutes).toBe(585 + 16);
  });

  it('phase de poule terminée : finales prêtes avec les bonnes équipes', () => {
    const events = [
      score('M1', 5, 1), // 1 bat 2 (écart 4 : bonus offensif)
      score('M2', 2, 3), // 4 bat 3
      score('M3', 3, 3), // nul 1-3
      score('M4', 1, 2), // 4 bat 2
      score('M5', 4, 0), // 1 bat 4
      score('M6', 2, 1), // 2 bat 3
    ];
    const s = projectTournament(setup, events);
    expect(s.pools[0]!.complete).toBe(true);
    const order = s.pools[0]!.standings.map((r) => r.teamId);
    expect(order).toEqual(['t-A.1', 't-A.4', 't-A.2', 't-A.3']);
    expect(s.matches.find((m) => m.id === 'M7')).toMatchObject({ status: 'ready', homeId: 't-A.2', awayId: 't-A.3' });
    expect(s.matches.find((m) => m.id === 'M8')).toMatchObject({ status: 'ready', homeId: 't-A.1', awayId: 't-A.4' });
    expect(s.matches.find((m) => m.id === 'M8')!.refereeIds.sort()).toEqual(['t-A.2', 't-A.3']);
  });

  it('égalité en finale : mort subite requise, puis vainqueur et point en plus', () => {
    const base = [score('M1', 5, 1), score('M2', 2, 3), score('M3', 3, 3), score('M4', 1, 2), score('M5', 4, 0), score('M6', 2, 1)];
    let s = projectTournament(setup, [...base, score('M8', 2, 2)]);
    expect(s.matches.find((m) => m.id === 'M8')!.status).toBe('needs_sudden_death');
    s = projectTournament(setup, [...base, score('M8', 2, 2), { id: 'sd', at: 'x', type: 'sudden_death_won', matchId: 'M8', side: 'away' }]);
    const m8 = s.matches.find((m) => m.id === 'M8')!;
    expect(m8).toMatchObject({ status: 'played', winnerId: 't-A.4', loserId: 't-A.1', bySuddenDeath: true });
    expect(m8.result!.away.score).toBe(3);
  });

  it('correction : le dernier score saisi remplace le précédent', () => {
    const s = projectTournament(setup, [score('M1', 5, 1), score('M1', 1, 5)]);
    expect(s.matches[0]!.result!.winner).toBe('away');
    expect(s.matches[0]).toMatchObject({ homeScore: 1, awayScore: 5 });
  });

  it('score effacé : le match redevient jouable', () => {
    const s = projectTournament(setup, [score('M1', 5, 1), { id: 'c', at: 'x', type: 'score_cleared', matchId: 'M1' }]);
    expect(s.matches[0]!.status).toBe('ready');
  });

  it('même événement reçu deux fois : compté une seule fois', () => {
    const e = score('M1', 5, 1);
    const s = projectTournament(setup, [e, e]);
    expect(s.pools[0]!.standings.find((r) => r.teamId === 't-A.1')!.played).toBe(1);
  });

  it('forfait : 5 points pour l\'équipe présente, aucun essai compté', () => {
    const s = projectTournament(setup, [{ id: 'f', at: 'x', type: 'forfeit_declared', matchId: 'M1', side: 'home' }]);
    const m1 = s.matches[0]!;
    expect(m1).toMatchObject({ status: 'played', forfeit: 'home', winnerId: 't-A.2' });
    expect(m1.result!.away.matchPoints).toBe(5);
    expect(m1.result!.home.matchPoints).toBe(0);
  });

  it('événement sur un match inconnu : ignoré', () => {
    const s = projectTournament(setup, [score('M99', 1, 0)]);
    expect(s.matches.every((m) => m.status !== 'played')).toBe(true);
  });
});

describe('suivi de tournoi : féria 12', () => {
  const cats: Record<string, CategoryCode> = {
    'P1.1': 'MIXTE', 'P1.2': 'MIXTE', 'P1.3': 'P35',
    'P2.1': 'MIXTE', 'P2.2': 'MIXTE', 'P2.3': 'MIXTE',
    'P3.1': 'OPEN_M', 'P3.2': 'MIXTE', 'P3.3': 'P35',
    'P4.1': 'MIXTE', 'P4.2': 'MIXTE', 'P4.3': 'M35',
  };
  const setup = setupOf('feria-12', FERIA_RULES, cats);

  it('le bonus de la grille s\'applique selon les catégories des équipes', () => {
    // M1T1 : P1.1 (Mixte, niveau 2) contre P1.2 (Mixte) : pas de bonus
    // M5T1 : P1.3 (P35, niveau 1) contre P1.1 (Mixte, niveau 2) : bonus de 1 essai à P1.1 (away)
    const s = projectTournament(setup, [score('M5T1', 2, 2)]);
    const m = s.matches.find((x) => x.id === 'M5T1')!;
    expect(m.result!.away.handicap).toBe(1);
    expect(m.result!.winner).toBe('away');
    expect(m.homeScore).toBe(2);
  });

  it('catégorie manquante : avertissement, match non calculé', () => {
    const noCat = { ...setup, teams: setup.teams.map((t) => ({ id: t.id, name: t.name })) };
    const s = projectTournament(noCat, [score('M1T1', 2, 1)]);
    expect(s.warnings.join(' ')).toMatch(/M1T1/);
    expect(s.matches.find((m) => m.id === 'M1T1')!.status).toBe('ready');
  });

  it('après les poules : les 3es de poule jouent M7, la suite attend les résultats', () => {
    const pool: TournamentEvent[] = [];
    // Poules 1 à 4 : victoires 2-0 dans l'ordre des places (1er bat 2e et 3e, 2e bat 3e), pour que les rangs soient connus.
    for (const m of setup.program.matches.filter((x) => x.stage === 'pool')) {
      const h = m.home as { n: number };
      const a = m.away as { n: number };
      pool.push(score(m.id, h.n < a.n ? 2 : 0, h.n < a.n ? 0 : 2));
    }
    let s = projectTournament(setup, pool);
    const m7 = s.matches.find((m) => m.id === 'M7T1')!;
    expect(m7).toMatchObject({ status: 'ready', homeId: 't-P1.3', awayId: 't-P2.3' });
    const m10 = s.matches.find((m) => m.id === 'M10T1')!;
    expect(m10.status).toBe('waiting');

    // 7T1 : P1.3 (P35) contre P2.3 (Mixte) : le Mixte reçoit 1 essai de grille ; 1-2 => 1-3 avec bonus
    s = projectTournament(setup, [...pool, score('M7T1', 2, 2)]);
    const m7b = s.matches.find((m) => m.id === 'M7T1')!;
    expect(m7b.result!.winner).toBe('away');
  });
});

describe('suivi de tournoi : égalité en féria', () => {
  const allMixte = Object.fromEntries(positions(findTemplate('feria-12')!.program).map((p) => [p, 'MIXTE' as CategoryCode]));
  const base = setupOf('feria-12', FERIA_RULES, allMixte);
  const win = (m: { id: string; home: unknown; away: unknown }): TournamentEvent => {
    const h = m.home as { n: number };
    const a = m.away as { n: number };
    return score(m.id, h.n < a.n ? 2 : 0, h.n < a.n ? 0 : 2);
  };
  const pool = base.program.matches.filter((x) => x.stage === 'pool').map(win);

  it("égalité sur un match qui alimente la suite (demi-finale) : mort subite", () => {
    let s = projectTournament(base, [...pool, score('M7T1', 2, 2)]);
    expect(s.matches.find((m) => m.id === 'M7T1')!.status).toBe('needs_sudden_death');
    expect(s.matches.find((m) => m.id === 'M10T1')!.status).toBe('waiting');
    s = projectTournament(base, [...pool, score('M7T1', 2, 2), { id: 'sd', at: 'x', type: 'sudden_death_won', matchId: 'M7T1', side: 'home' }]);
    expect(s.matches.find((m) => m.id === 'M7T1')).toMatchObject({ status: 'played', winnerId: 't-P1.3', loserId: 't-P2.3', bySuddenDeath: true });
  });

  it("égalité à score terrain égal mais départagée par la grille : pas de mort subite", () => {
    const mixed = setupOf('feria-12', FERIA_RULES, { ...allMixte, 'P1.3': 'P35' });
    const s = projectTournament(mixed, [...pool, score('M7T1', 2, 2)]);
    const m = s.matches.find((x) => x.id === 'M7T1')!;
    expect(m.status).toBe('played');
    expect(m.winnerId).toBe('t-P2.3');
    expect(m.bySuddenDeath).toBe(false);
  });

  it("égalité en match de places finales (rien ne suit) : même place, pas de mort subite", () => {
    const upTo = (events: TournamentEvent[]) => projectTournament(base, events);
    const events: TournamentEvent[] = [...pool];
    const decide = (id: string, h: number, a: number, sd?: 'home' | 'away') => {
      events.push(score(id, h, a));
      if (sd) events.push({ id: `sd-${id}`, at: 'x', type: 'sudden_death_won', matchId: id, side: sd });
    };
    // demi-finales de classement (M7 à M9, sur les deux terrains)
    for (const id of ['M7T1', 'M7T2', 'M8T1', 'M8T2', 'M9T1', 'M9T2']) decide(id, 2, 0);
    // matchs de places (M10 à M12) : M10T1 à égalité
    decide('M10T1', 1, 1);
    const m = upTo(events).matches.find((x) => x.id === 'M10T1')!;
    expect(m).toMatchObject({ status: 'played', sharedPlace: true });
    expect(m.winnerId).toBeUndefined();
    expect(m.bySuddenDeath).toBeUndefined();
  });
});

describe('classement final', () => {
  it('open 4 équipes : places 1 à 4 selon les matchs de classement', async () => {
    const { finalRanking } = await import('../src/index.js');
    const setup = setupOf('open-4');
    const base = [score('M1', 5, 1), score('M2', 2, 3), score('M3', 3, 3), score('M4', 1, 2), score('M5', 4, 0), score('M6', 2, 1)];
    let r = finalRanking(setup, projectTournament(setup, base));
    expect(r.map((x) => x.teamId)).toEqual([undefined, undefined, undefined, undefined]);
    r = finalRanking(setup, projectTournament(setup, [...base, score('M7', 1, 3), score('M8', 4, 2)]));
    // M7 : 2e A.2 (home) contre 3e A.3 ; M8 : A.1 contre A.4
    expect(r.map((x) => x.teamId)).toEqual(['t-A.1', 't-A.4', 't-A.3', 't-A.2']);
  });

  it('poule unique : classement de poule une fois terminée', async () => {
    const { finalRanking } = await import('../src/index.js');
    const setup = setupOf('open-5');
    const events = setup.program.matches.map((m) => {
      const h = (m.home as { n: number }).n;
      const a = (m.away as { n: number }).n;
      return score(m.id, h < a ? 3 : 0, h < a ? 0 : 3);
    });
    const r = finalRanking(setup, projectTournament(setup, events));
    expect(r.map((x) => x.teamId)).toEqual(['t-A.1', 't-A.2', 't-A.3', 't-A.4', 't-A.5']);
  });
});

describe('signatures de match', () => {
  const setup = setupOf('open-4');
  const first = () => projectTournament(setup, []).matches[0]!;
  const e = (n: number, ev: object) => ({ id: `e${n}`, at: `2026-12-06T10:0${n}:00Z`, ...ev }) as TournamentEvent;

  it('un match sans signature n\'en a aucune', () => {
    expect(first().signatures).toEqual({});
  });

  it('la signature est valable tant que le score signé est le score actuel', () => {
    const id = first().id;
    const events = [
      e(1, { type: 'score_entered', matchId: id, home: 3, away: 2 }),
      e(2, { type: 'match_signed', matchId: id, role: 'home', home: 3, away: 2 }),
      e(3, { type: 'match_signed', matchId: id, role: 'referee', home: 3, away: 2 }),
    ];
    expect(projectTournament(setup, events).matches[0]!.signatures).toEqual({ home: 'valid', referee: 'valid' });
  });

  it('le second arbitre signe à part', () => {
    const setup = setupOf('open-4');
    const id = projectTournament(setup, []).matches[0]!.id;
    const events = [
      e(1, { type: 'score_entered', matchId: id, home: 3, away: 2 }),
      e(2, { type: 'match_signed', matchId: id, role: 'referee', home: 3, away: 2 }),
      e(3, { type: 'match_signed', matchId: id, role: 'referee2', home: 3, away: 2 }),
    ];
    expect(projectTournament(setup, events).matches[0]!.signatures).toEqual({ referee: 'valid', referee2: 'valid' });
  });

  it('un score modifié après la signature la rend caduque, un score effacé aussi', () => {
    const id = first().id;
    const signed = [
      e(1, { type: 'score_entered', matchId: id, home: 3, away: 2 }),
      e(2, { type: 'match_signed', matchId: id, role: 'home', home: 3, away: 2 }),
    ];
    const changed = projectTournament(setup, [...signed, e(3, { type: 'score_entered', matchId: id, home: 3, away: 3 })]);
    expect(changed.matches[0]!.signatures).toEqual({ home: 'outdated' });
    const cleared = projectTournament(setup, [...signed, e(3, { type: 'score_cleared', matchId: id })]);
    expect(cleared.matches[0]!.signatures).toEqual({ home: 'outdated' });
    const resigned = projectTournament(setup, [...signed, e(3, { type: 'score_entered', matchId: id, home: 3, away: 3 }), e(4, { type: 'match_signed', matchId: id, role: 'home', home: 3, away: 3 })]);
    expect(resigned.matches[0]!.signatures).toEqual({ home: 'valid' });
  });
});
