import { buildProgram, type RawMatch } from './program.js';
import type { FormatTemplate } from './types.js';

/** Poule unique jouée sur un terrain : liste (équipe 1, équipe 2, arbitre) dans l'ordre des matchs. */
function single(pool: string, triples: readonly (readonly [number, number, number])[]): RawMatch[] {
  return triples.map(([i, j, r], slot) => [slot, 1, `${pool}.${i}`, `${pool}.${j}`, `${pool}.${r}`] as const);
}

/** Matchs de classement sur un terrain, à partir du créneau `from`. */
function seq(from: number, rows: readonly (readonly [string, string, string])[]): RawMatch[] {
  return rows.map(([h, a, r], k) => [from + k, 1, h, a, r] as const);
}

const open3: FormatTemplate = {
  key: 'open-3',
  label: '3 équipes : poule unique en aller-retour',
  teams: 3,
  fields: 1,
  confirmed: false,
  note: "L'ordre des 6 matchs est une proposition ; la feuille de la ligue indique x1 arbitrage par équipe alors que le décompte donne 2.",
  program: buildProgram({
    pools: [{ id: 'A', size: 3 }],
    fields: 1,
    poolRounds: 2,
    pool: single('A', [[1, 2, 3], [2, 3, 1], [3, 1, 2], [2, 1, 3], [3, 2, 1], [1, 3, 2]]),
  }),
};

const open4: FormatTemplate = {
  key: 'open-4',
  label: '4 équipes : poule unique, match pour la 3e place et finale',
  teams: 4,
  fields: 1,
  confirmed: true,
  program: buildProgram({
    pools: [{ id: 'A', size: 4 }],
    fields: 1,
    pool: single('A', [[1, 2, 4], [3, 4, 1], [1, 3, 2], [2, 4, 3], [1, 4, 3], [2, 3, 4]]),
    placement: seq(6, [
      ['#3:A', '#4:A', '#1:A'],
      ['#1:A', '#2:A', 'any(#3:A|#4:A)'],
    ]),
  }),
};

const open5: FormatTemplate = {
  key: 'open-5',
  label: '5 équipes : poule unique (10 matchs)',
  teams: 5,
  fields: 1,
  confirmed: true,
  program: buildProgram({
    pools: [{ id: 'A', size: 5 }],
    fields: 1,
    pool: single('A', [[1, 2, 5], [3, 4, 2], [1, 5, 4], [2, 3, 1], [4, 5, 2], [1, 3, 5], [2, 4, 1], [3, 5, 4], [1, 4, 3], [2, 5, 3]]),
  }),
};

const open6: FormatTemplate = {
  key: 'open-6',
  label: '6 équipes : 2 poules de 3, 5e/6e place, petite finale, finale',
  teams: 6,
  fields: 1,
  confirmed: true,
  program: buildProgram({
    pools: [{ id: 'A', size: 3 }, { id: 'B', size: 3 }],
    fields: 1,
    pool: [
      [0, 1, 'A.1', 'A.2', 'B.1'],
      [1, 1, 'B.2', 'B.3', 'A.2'],
      [2, 1, 'A.1', 'A.3', 'B.3'],
      [3, 1, 'B.2', 'B.1', 'A.1'],
      [4, 1, 'A.2', 'A.3', 'B.2'],
      [5, 1, 'B.3', 'B.1', 'A.3'],
    ],
    placement: seq(6, [
      ['#3:A', '#3:B', 'any(#1:A|#1:B)'],
      ['#2:A', '#2:B', 'any(#3:A|#3:B)'],
      ['#1:A', '#1:B', 'any(#2:A|#2:B)'],
    ]),
  }),
};

// Poule A = poule de 4, poule B = poule de 3.
const placement7 = [
  ['#3:B', '#3:A', '#4:A'],
  ['#2:A', '#2:B', 'any(#3:A|#3:B)'],
  ['#1:A', '#1:B', 'any(#2:A|#2:B)'],
] as const;

const open7one: FormatTemplate = {
  key: 'open-7-1t',
  label: '7 équipes sur 1 terrain : poule de 4 et poule de 3, puis matchs de classement',
  teams: 7,
  fields: 1,
  confirmed: true,
  program: buildProgram({
    pools: [{ id: 'A', size: 4 }, { id: 'B', size: 3 }],
    fields: 1,
    pool: [
      [0, 1, 'A.1', 'A.2', 'B.3'],
      [1, 1, 'B.1', 'B.2', 'A.1'],
      [2, 1, 'A.3', 'A.4', 'B.2'],
      [3, 1, 'B.1', 'B.3', 'A.2'],
      [4, 1, 'A.1', 'A.3', 'B.1'],
      [5, 1, 'B.2', 'B.3', 'A.3'],
      [6, 1, 'A.2', 'A.4', 'B.1'],
      [7, 1, 'A.1', 'A.4', 'B.2'],
      [8, 1, 'A.2', 'A.3', 'B.3'],
    ],
    placement: seq(9, placement7),
  }),
};

const open7two: FormatTemplate = {
  key: 'open-7-2t',
  label: '7 équipes sur 2 terrains : poule de 4 (T1), poule de 3 (T2), puis matchs de classement',
  teams: 7,
  fields: 2,
  confirmed: false,
  note: 'Phase de poule reprise du programme de la ligue ; les matchs de classement sont ceux du format à 1 terrain, joués sur T1.',
  program: buildProgram({
    pools: [{ id: 'A', size: 4 }, { id: 'B', size: 3 }],
    fields: 2,
    pool: [
      [0, 1, 'A.1', 'A.2', 'B.3'],
      [1, 1, 'A.3', 'A.4', 'B.2'],
      [2, 1, 'A.1', 'A.3', 'B.2'],
      [3, 1, 'A.2', 'A.4', 'B.1'],
      [4, 1, 'A.1', 'A.4', 'B.1'],
      [5, 1, 'A.2', 'A.3', 'B.3'],
      [0, 2, 'B.1', 'B.2', 'A.3'],
      [2, 2, 'B.1', 'B.3', 'A.4'],
      [4, 2, 'B.2', 'B.3', 'A.2'],
    ],
    placement: seq(6, placement7),
  }),
};

const open8: FormatTemplate = {
  key: 'open-8-1t',
  label: '8 équipes sur 1 terrain : 2 poules de 4, puis matchs de classement',
  teams: 8,
  fields: 1,
  confirmed: false,
  note: 'Phase de poule reprise du programme de la ligue ; arbitres des matchs de classement à confirmer.',
  program: buildProgram({
    pools: [{ id: 'A', size: 4 }, { id: 'B', size: 4 }],
    fields: 1,
    pool: [
      [0, 1, 'A.1', 'A.2', 'B.4'],
      [1, 1, 'B.1', 'B.2', 'A.1'],
      [2, 1, 'A.3', 'A.4', 'B.1'],
      [3, 1, 'B.3', 'B.4', 'A.2'],
      [4, 1, 'A.1', 'A.3', 'B.2'],
      [5, 1, 'B.1', 'B.3', 'A.3'],
      [6, 1, 'A.2', 'A.4', 'B.3'],
      [7, 1, 'B.2', 'B.4', 'A.2'],
      [8, 1, 'A.1', 'A.4', 'B.2'],
      [9, 1, 'B.1', 'B.4', 'A.1'],
      [10, 1, 'A.2', 'A.3', 'B.1'],
      [11, 1, 'B.2', 'B.3', 'A.4'],
    ],
    placement: seq(12, [
      ['#4:A', '#4:B', 'any(#1:A|#1:B)'],
      ['#3:A', '#3:B', 'any(#4:A|#4:B)'],
      ['#2:A', '#2:B', 'any(#3:A|#3:B)'],
      ['#1:A', '#1:B', 'any(#2:A|#2:B)'],
    ]),
  }),
};

/**
 * 8 équipes sur 2 terrains (programme de la ligue, date D3) : poule A sur T1, poule B sur T2, l'arbitre vient de l'autre poule ;
 * puis demi-finales basse et haute sur chaque terrain, places 5-6 / 7-8 et finale / petite finale.
 */
const open8two: FormatTemplate = {
  key: 'open-8-2t',
  label: '8 équipes sur 2 terrains : 2 poules de 4 (une par terrain), demi-finales haute et basse, puis finales',
  teams: 8,
  fields: 2,
  confirmed: true,
  program: buildProgram({
    pools: [{ id: 'A', size: 4 }, { id: 'B', size: 4 }],
    fields: 2,
    pool: [
      [0, 1, 'A.1', 'A.4', 'B.2'],
      [1, 1, 'A.2', 'A.3', 'B.4'],
      [2, 1, 'A.1', 'A.3', 'B.2'],
      [3, 1, 'A.2', 'A.4', 'B.3'],
      [4, 1, 'A.3', 'A.4', 'B.1'],
      [5, 1, 'A.1', 'A.2', 'B.3'],
      [0, 2, 'B.1', 'B.4', 'A.2'],
      [1, 2, 'B.2', 'B.3', 'A.4'],
      [2, 2, 'B.1', 'B.3', 'A.2'],
      [3, 2, 'B.2', 'B.4', 'A.3'],
      [4, 2, 'B.3', 'B.4', 'A.1'],
      [5, 2, 'B.1', 'B.2', 'A.3'],
    ],
    placement: [
      [6, 1, '#3:A', '#4:B', '#1:A'],
      [6, 2, '#3:B', '#4:A', '#1:B'],
      [7, 1, '#1:A', '#2:B', '#3:A'],
      [7, 2, '#1:B', '#2:A', '#3:B'],
      [8, 1, 'W:M7T1', 'W:M7T2', 'any(W:M8T1|W:M8T2)'],
      [8, 2, 'L:M7T1', 'L:M7T2', 'any(L:M8T1|L:M8T2)'],
      [9, 1, 'W:M8T1', 'W:M8T2', 'any(W:M7T1|W:M7T2)'],
      [9, 2, 'L:M8T1', 'L:M8T2', 'any(L:M7T1|L:M7T2)'],
    ],
  }),
};

// Poule A (5 équipes) sur T1, poule B (4 équipes) sur T2.
const open9: FormatTemplate = {
  key: 'open-9',
  label: '9 équipes : poule de 5 (T1) et poule de 4 (T2), puis classement croisé',
  teams: 9,
  fields: 2,
  confirmed: false,
  note: 'Phase de poule reprise du programme de la ligue ; arbitres de 3 des 4 matchs de classement à confirmer.',
  program: buildProgram({
    pools: [{ id: 'A', size: 5 }, { id: 'B', size: 4 }],
    fields: 2,
    pool: [
      ...([[1, 2, 4], [3, 4, 2], [1, 5, 1], [2, 3, 4], [4, 5, 2], [1, 3, 1], [2, 4, 3], [3, 5, 2], [1, 4, 3], [2, 5, 4]] as const).map(
        ([i, j, r], s) => [s, 1, `A.${i}`, `A.${j}`, `B.${r}`] as const,
      ),
      ...([[0, 1, 2, 5], [2, 3, 4, 2], [4, 1, 3, 3], [6, 2, 4, 1], [8, 1, 4, 3], [9, 2, 3, 4]] as const).map(
        ([s, i, j, r]) => [s, 2, `B.${i}`, `B.${j}`, `A.${r}`] as const,
      ),
    ],
    placement: [
      [10, 1, '#4:A', '#4:B', '#5:A'],
      [10, 2, '#3:A', '#3:B', '#1:A'],
      [11, 1, '#1:A', '#1:B', 'any(#3:A|#3:B)'],
      [11, 2, '#2:A', '#2:B', 'any(#4:A|#4:B)'],
    ],
  }),
};

const pairs5 = [[1, 2, 5], [3, 4, 2], [1, 5, 4], [2, 3, 1], [4, 5, 2], [1, 3, 5], [2, 4, 1], [3, 5, 4], [1, 4, 3], [2, 5, 3]] as const;
const open10: FormatTemplate = {
  key: 'open-10',
  label: '10 équipes : 2 poules de 5 (une par terrain), puis matchs de classement',
  teams: 10,
  fields: 2,
  confirmed: false,
  note: "Phase de poule reprise du programme de la ligue (l'arbitre vient de l'autre poule) ; matchs de classement à confirmer.",
  program: buildProgram({
    pools: [{ id: 'A', size: 5 }, { id: 'B', size: 5 }],
    fields: 2,
    pool: [
      ...pairs5.map(([i, j, r], s) => [s, 1, `A.${i}`, `A.${j}`, `B.${r}`] as const),
      ...pairs5.map(([i, j, r], s) => [s, 2, `B.${i}`, `B.${j}`, `A.${r}`] as const),
    ],
    placement: [
      [10, 1, '#5:A', '#5:B', '#1:A'],
      [10, 2, '#4:A', '#4:B', '#1:B'],
      [11, 1, '#2:A', '#2:B', 'any(#5:A|#5:B)'],
      [11, 2, '#3:A', '#3:B', 'any(#4:A|#4:B)'],
      [12, 1, '#1:A', '#1:B', 'any(#2:A|#2:B)'],
    ],
  }),
};

/** Féria à 12 : 4 poules de 3 ; T1 = poules 1 et 2, T2 = poules 3 et 4. */
const feria12: FormatTemplate = {
  key: 'feria-12',
  label: 'Féria 12 équipes : 4 poules de 3, puis matchs de classement par niveau',
  teams: 12,
  fields: 2,
  confirmed: true,
  program: buildProgram({
    pools: [1, 2, 3, 4].map((n) => ({ id: `P${n}`, size: 3 })),
    fields: 2,
    pool: [
      [0, 1, 'P1.1', 'P1.2', 'P2.3'],
      [1, 1, 'P2.1', 'P2.2', 'P1.3'],
      [2, 1, 'P1.2', 'P1.3', 'P2.1'],
      [3, 1, 'P2.2', 'P2.3', 'P1.1'],
      [4, 1, 'P1.3', 'P1.1', 'P2.2'],
      [5, 1, 'P2.3', 'P2.1', 'P1.2'],
      [0, 2, 'P3.1', 'P3.2', 'P4.3'],
      [1, 2, 'P4.1', 'P4.2', 'P3.3'],
      [2, 2, 'P3.2', 'P3.3', 'P4.1'],
      [3, 2, 'P4.2', 'P4.3', 'P3.1'],
      [4, 2, 'P3.3', 'P3.1', 'P4.2'],
      [5, 2, 'P4.3', 'P4.1', 'P3.2'],
    ],
    placement: [
      [6, 1, '#3:P1', '#3:P2', '#1:P1'],
      [6, 2, '#3:P3', '#3:P4', '#1:P4'],
      [7, 1, '#2:P1', '#2:P2', '#3:P1'],
      [7, 2, '#2:P3', '#2:P4', '#3:P4'],
      [8, 1, '#1:P1', '#1:P2', '#2:P1'],
      [8, 2, '#1:P3', '#1:P4', '#2:P4'],
      [9, 1, 'W:M7T1', 'W:M7T2', 'W:M9T1'],
      [9, 2, 'L:M7T1', 'L:M7T2', 'W:M9T2'],
      [10, 1, 'W:M8T1', 'W:M8T2', 'W:M10T1'],
      [10, 2, 'L:M8T1', 'L:M8T2', 'W:M10T2'],
      [11, 1, 'W:M9T1', 'W:M9T2', 'W:M11T1'],
      [11, 2, 'L:M9T1', 'L:M9T2', 'W:M11T2'],
    ],
  }),
};

export const FORMAT_TEMPLATES: readonly FormatTemplate[] = [
  open3, open4, open5, open6, open7one, open7two, open8, open8two, open9, open10, feria12,
];

export function findTemplate(key: string): FormatTemplate | undefined {
  return FORMAT_TEMPLATES.find((t) => t.key === key);
}
