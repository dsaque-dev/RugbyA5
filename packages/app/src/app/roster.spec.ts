import { describe, expect, it } from 'vitest';
import { emptyCoach, emptyPlayer, emptyReferee } from './match-sheet';
import { isOnSheet, newRosterEntries, personKey, pickReferee, rosterFromSheet, togglePlayer, type RosterEntry } from './roster';

const entry = (last: string, licence: string, extra: Partial<RosterEntry> = {}): RosterEntry => ({
  id: last, team_id: 't', kind: 'player', last_name: last, first_name: 'A', licence, minor: false, trained: false, qualification: '', ...extra,
});

describe('effectif', () => {
  it('identifie une personne par sa licence, sinon par son nom', () => {
    expect(personKey({ last_name: 'X', first_name: 'Y', licence: '2001 052 123456' })).toBe('l:2001052123456');
    expect(personKey({ last_name: 'Durand', first_name: 'Léa', licence: 'PASS RUGBY1' })).toBe('n:durand|léa');
  });

  it('coche et décoche un joueur sur la feuille, au plus 11', () => {
    const a = entry('Durand', '2001052123456');
    let players = togglePlayer([emptyPlayer()], a);
    expect(players).toHaveLength(1);
    expect(isOnSheet(players, a)).toBe(true);
    players = togglePlayer(players, a);
    expect(players).toHaveLength(1);
    expect(isOnSheet(players, a)).toBe(false);
    const full = Array.from({ length: 11 }, (_, i) => ({ last_name: `N${i}`, first_name: 'P', licence: `200105212${String(1000 + i)}` }));
    expect(togglePlayer(full, a)).toHaveLength(11);
  });

  it("une licence ou un nom déjà sur la feuille compte comme présent, et un joueur mineur reste mineur", () => {
    const a = entry('Durand', '2001052123456', { minor: true });
    expect(togglePlayer([emptyPlayer()], a)[0]).toMatchObject({ minor: true });
    expect(isOnSheet([{ last_name: 'autre', first_name: 'nom', licence: '2001 0521 23456' }], a)).toBe(true);
  });

  it("propose d'ajouter à l'effectif seulement les personnes nouvelles", () => {
    const sheet = {
      players: [{ last_name: 'Durand', first_name: 'A', licence: '2001052123456' }, { last_name: 'Neuf', first_name: 'B', licence: '1999112123456', minor: true }],
      referees: [{ last_name: 'Arb', first_name: 'C', licence: 'PASS RUGBY1', trained: true }, emptyReferee()],
      coach: { ...emptyCoach(), last_name: 'Coach', first_name: 'D', qualification: 'D' as const },
    };
    expect(rosterFromSheet(sheet)).toHaveLength(4);
    const news = newRosterEntries([entry('Durand', '2001052123456')], sheet);
    expect(news.map((e) => `${e.kind}:${e.last_name}`)).toEqual(['player:Neuf', 'referee:Arb', 'coach:Coach']);
    expect(news[0]).toMatchObject({ minor: true });
  });

  it("place un arbitre de l'effectif sur la première ligne libre", () => {
    const e = entry('Arb', 'PASS RUGBY1', { kind: 'referee', trained: true });
    const list = pickReferee([{ last_name: 'Déjà', first_name: 'X', licence: '' }, emptyReferee()], e);
    expect(list.map((r) => r.last_name)).toEqual(['Déjà', 'Arb']);
    expect(pickReferee(list, e).map((r) => r.last_name)).toEqual(['Déjà', 'Arb']);
  });
});
