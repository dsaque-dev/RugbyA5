import { positions } from '@rugby-a5/rules';
import { projectTournament } from '@rugby-a5/tournament';
import { describe, expect, it } from 'vitest';
import { programFor, rulesFor } from './formats';
import { buildSheet } from './programme';

function sheet() {
  const program = programFor('open-8-2t');
  const assignment: Record<string, string> = {};
  positions(program).forEach((pos, i) => (assignment[pos] = `t${i + 1}`));
  const setup = {
    program,
    assignment,
    teams: Array.from({ length: 8 }, (_, i) => ({ id: `t${i + 1}`, name: `Équipe ${i + 1}` })),
    rules: rulesFor('open-8-2t'),
    halfMinutes: 6,
    transitionMinutes: 2,
    startMinutes: 9 * 60 + 45,
  };
  return buildSheet(setup, projectTournament(setup, []));
}

describe('feuille de programme', () => {
  const s = sheet();

  it('liste les équipes des deux poules avec leur nombre d\'arbitrages', () => {
    expect(s.pools.map((p) => p.id)).toEqual(['A', 'B']);
    expect(s.pools[0]!.teams.map((t) => t.name)).toEqual(['Équipe 1', 'Équipe 2', 'Équipe 3', 'Équipe 4']);
    expect(s.pools[0]!.teams.every((t) => t.refereeing >= 0)).toBe(true);
  });

  it('forme une phase finale haute et une basse, avec les rangs de poule', () => {
    expect(s.finals.map((g) => g.title)).toEqual(['HAUTE', 'BASSE']);
    expect(s.finals[0]!.rows.map((r) => r.label)).toEqual(['1PA', '1PB', '2PA', '2PB']);
    expect(s.finals[1]!.rows.map((r) => r.label)).toEqual(['3PA', '3PB', '4PA', '4PB']);
  });

  it('présente un tableau par terrain : poule, durée, puis établissement des classements', () => {
    expect(s.fields).toHaveLength(2);
    const t1 = s.fields[0]!;
    expect(t1.title).toBe('POULE A - Terrain 1');
    expect(t1.rows[0]).toMatchObject({ time: '9h45', category: 'POULE A', duration: '2x6min', number: '1' });
    expect(t1.rows.filter((r) => r.startsPlacement)).toHaveLength(1);
    const placement = t1.rows.filter((r) => r.placement).map((r) => r.category);
    expect(placement).toContain('1/2 finale Haute');
    expect(placement).toContain('Finale');
  });

  it('montre les références tant que les équipes ne sont pas connues', () => {
    const semi = s.fields.flatMap((f) => f.rows).find((r) => r.category === '1/2 finale Haute')!;
    expect(semi.home).toMatch(/^[12]P[AB]$/);
  });
});
