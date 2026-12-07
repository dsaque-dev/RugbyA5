import { parseRef, formatRef } from './refs.js';
import type { Assignment, PoolSpec, Program, ProgramMatch, MatchStage, TeamRef } from './types.js';
import type { TeamId } from '../types.js';

/** Match écrit en texte, avant numérotation : créneau, terrain, équipe 1, équipe 2, arbitre. */
export type RawMatch = readonly [slot: number, field: number, home: string, away: string, referee: string];

/**
 * Construit un programme. Les matchs reçoivent leur numéro par terrain dans l'ordre des créneaux :
 * M1, M2… avec un seul terrain, M1T1, M1T2… avec plusieurs.
 */
export function buildProgram(opts: {
  pools: PoolSpec[];
  fields: number;
  poolRounds?: number;
  pool: readonly RawMatch[];
  placement?: readonly RawMatch[];
}): Program {
  const tagged: { raw: RawMatch; stage: MatchStage }[] = [
    ...opts.pool.map((raw) => ({ raw, stage: 'pool' as const })),
    ...(opts.placement ?? []).map((raw) => ({ raw, stage: 'placement' as const })),
  ];
  const perField = new Map<number, number>();
  const sorted = [...tagged].sort((a, b) => a.raw[0] - b.raw[0] || a.raw[1] - b.raw[1]);
  const matches: ProgramMatch[] = sorted.map(({ raw, stage }) => {
    const [slot, field, home, away, referee] = raw;
    const n = (perField.get(field) ?? 0) + 1;
    perField.set(field, n);
    const id = opts.fields > 1 ? `M${n}T${field}` : `M${n}`;
    return { id, slot, field, stage, home: parseRef(home), away: parseRef(away), referee: parseRef(referee) };
  });
  return { pools: opts.pools, fields: opts.fields, poolRounds: opts.poolRounds ?? 1, matches };
}

/** Places de poule d'un programme, par ordre de poule puis de numéro : ["A.1", "A.2", …]. */
export function positions(program: Program): string[] {
  return program.pools.flatMap((p) => Array.from({ length: p.size }, (_, i) => `${p.id}.${i + 1}`));
}

/** Équipe désignée par une référence, si elle est connue d'avance (place de poule affectée). */
export function resolveTeam(ref: TeamRef, assignment: Assignment): TeamId | undefined {
  return ref.kind === 'pos' ? assignment[formatRef(ref)] : undefined;
}

/** Vérifie qu'une affectation couvre exactement les places du programme, sans équipe en double. */
export function checkAssignment(program: Program, assignment: Assignment): string[] {
  const problems: string[] = [];
  const expected = new Set(positions(program));
  for (const p of expected) if (!assignment[p]) problems.push(`Place ${p} sans équipe`);
  for (const k of Object.keys(assignment)) if (!expected.has(k)) problems.push(`Place inconnue : ${k}`);
  const seen = new Set<string>();
  for (const t of Object.values(assignment)) {
    if (seen.has(t)) problems.push(`Équipe ${t} affectée deux fois`);
    seen.add(t);
  }
  return problems;
}
