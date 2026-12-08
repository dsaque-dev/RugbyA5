import { describe, expect, it } from 'vitest';
import { fittingSize, proposeSelection } from './selection';

const e = (id: string, clubId: string, at: string) => ({ id, clubId, at });

describe("sélection des équipes inscrites", () => {
  it("garde d'abord une équipe par club, puis comble par ordre d'arrivée", () => {
    const entries = [e('a1', 'A', '01'), e('a2', 'A', '02'), e('b1', 'B', '03'), e('c1', 'C', '04'), e('a3', 'A', '05')];
    const r = proposeSelection(entries, 4);
    expect(r.accepted).toEqual(['a1', 'a2', 'b1', 'c1']);
    expect(r.waiting).toEqual(['a3']);
  });
  it("une équipe de plus arrivée plus tôt ne passe pas devant la première équipe d'un autre club", () => {
    const entries = [e('a1', 'A', '01'), e('a2', 'A', '02'), e('b1', 'B', '03')];
    expect(proposeSelection(entries, 2).accepted).toEqual(['a1', 'b1']);
  });
  it("si les clubs distincts dépassent la taille, les premiers arrivés sont retenus", () => {
    const entries = [e('a', 'A', '01'), e('b', 'B', '02'), e('c', 'C', '03'), e('d', 'D', '04')];
    const r = proposeSelection(entries, 3);
    expect(r.accepted).toEqual(['a', 'b', 'c']);
    expect(r.waiting).toEqual(['d']);
  });
  it('accepte tout le monde quand il y a moins d’inscrites que de places', () => {
    expect(proposeSelection([e('a', 'A', '01')], 4)).toEqual({ accepted: ['a'], waiting: [] });
  });
  it('propose la taille exacte, sinon la plus grande qui tient', () => {
    expect(fittingSize(8, [4, 5, 6, 8])).toEqual({ size: 8, exact: true });
    expect(fittingSize(7, [4, 5, 6, 8])).toEqual({ size: 6, exact: false });
    expect(fittingSize(3, [4, 5, 6, 8])).toEqual({ size: null, exact: false });
  });
});
