import { describe, expect, it } from 'vitest';
import { findTemplate, generateFeria16, placementPlaces } from '../../src/index.js';

const places = (key: string) =>
  Object.fromEntries([...placementPlaces(findTemplate(key)!.program)].map(([id, p]) => [id, `${p.lo}-${p.hi}${p.decidesPlaces ? '' : ' (suite)'}`]));

describe('places en jeu', () => {
  it('open 4 : 3e place puis finale', () => {
    expect(places('open-4')).toEqual({ M7: '3-4', M8: '1-2' });
  });
  it('open 6 : 5e/6e, 3e/4e, finale', () => {
    expect(places('open-6')).toEqual({ M7: '5-6', M8: '3-4', M9: '1-2' });
  });
  it('open 7 : la 4e de la poule de 4 est 7e sans jouer', () => {
    expect(places('open-7-1t')).toEqual({ M10: '5-6', M11: '3-4', M12: '1-2' });
  });
  it('open 8', () => {
    expect(places('open-8-1t')).toEqual({ M13: '7-8', M14: '5-6', M15: '3-4', M16: '1-2' });
  });
  it('open 10 : deux terrains', () => {
    expect(places('open-10')).toEqual({ M11T1: '9-10', M11T2: '7-8', M12T1: '3-4', M12T2: '5-6', M13T1: '1-2' });
  });
  it('féria 12 : demi-finales de niveau puis places', () => {
    expect(places('feria-12')).toEqual({
      M7T1: '9-12 (suite)', M7T2: '9-12 (suite)', M8T1: '5-8 (suite)', M8T2: '5-8 (suite)', M9T1: '1-4 (suite)', M9T2: '1-4 (suite)',
      M10T1: '9-10', M10T2: '11-12', M11T1: '5-6', M11T2: '7-8', M12T1: '1-2', M12T2: '3-4',
    });
  });
  it('féria 16 : quatre niveaux de quatre équipes', () => {
    const p = placementPlaces(generateFeria16());
    const decided = [...p.values()].filter((x) => x.decidesPlaces).map((x) => `${x.lo}-${x.hi}`).sort();
    expect(decided).toEqual(['1-2', '11-12', '13-14', '15-16', '3-4', '5-6', '7-8', '9-10']);
  });
});
