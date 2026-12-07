import { flattenRef, formatRef } from './refs.js';
import type { Issue, Program, ProgramMatch, TeamRef, TimingOptions } from './types.js';

/** Clé d'identité d'une équipe dans un créneau (deux références de même clé = même équipe). */
const key = formatRef;

function refProblems(program: Program, m: ProgramMatch, ref: TeamRef, byId: Map<string, ProgramMatch>, issues: Issue[]): void {
  for (const r of flattenRef(ref)) {
    if (r.kind === 'pos') {
      const pool = program.pools.find((p) => p.id === r.pool);
      if (!pool || r.n < 1 || r.n > pool.size) {
        issues.push({ severity: 'error', code: 'UNKNOWN_POSITION', matchId: m.id, message: `${m.id} : place ${key(r)} inconnue` });
      }
    } else if (r.kind === 'rank') {
      const pool = program.pools.find((p) => p.id === r.pool);
      if (!pool || r.rank < 1 || r.rank > pool.size) {
        issues.push({ severity: 'error', code: 'UNKNOWN_POSITION', matchId: m.id, message: `${m.id} : classement ${key(r)} inconnu` });
      } else {
        const unfinished = program.matches.some((x) => x.stage === 'pool' && x.slot >= m.slot && poolOf(x) === r.pool);
        if (unfinished) {
          issues.push({ severity: 'error', code: 'RANK_BEFORE_POOL_END', matchId: m.id, message: `${m.id} : ${key(r)} utilisé avant la fin de la poule ${r.pool}` });
        }
      }
    } else if (r.kind === 'winner' || r.kind === 'loser') {
      const src = byId.get(r.match);
      if (!src) {
        issues.push({ severity: 'error', code: 'UNKNOWN_MATCH_REF', matchId: m.id, message: `${m.id} : match ${r.match} inconnu` });
      } else if (src.slot >= m.slot) {
        issues.push({ severity: 'error', code: 'FORWARD_REF', matchId: m.id, message: `${m.id} : ${key(r)} n'est pas encore joué` });
      }
    }
  }
}

function poolOf(m: ProgramMatch): string | undefined {
  return m.home.kind === 'pos' ? m.home.pool : undefined;
}

/** Contrôle un programme : retourne la liste des problèmes (erreurs et avertissements). */
export function validateProgram(program: Program, timing?: TimingOptions): Issue[] {
  const issues: Issue[] = [];
  const byId = new Map<string, ProgramMatch>();
  for (const m of program.matches) {
    if (byId.has(m.id)) issues.push({ severity: 'error', code: 'DUPLICATE_MATCH_ID', matchId: m.id, message: `Numéro de match ${m.id} en double` });
    byId.set(m.id, m);
  }

  for (const m of program.matches) {
    if (m.field < 1 || m.field > program.fields) {
      issues.push({ severity: 'error', code: 'FIELD_OUT_OF_RANGE', matchId: m.id, message: `${m.id} : terrain ${m.field} inexistant` });
    }
    for (const r of [m.home, m.away, m.referee]) refProblems(program, m, r, byId, issues);
    if (key(m.home) === key(m.away)) {
      issues.push({ severity: 'error', code: 'SAME_TEAM_TWICE', matchId: m.id, message: `${m.id} : la même équipe des deux côtés` });
    }
  }

  // Un créneau : une équipe ne joue et n'arbitre qu'une fois, un arbitre ne joue pas.
  const slots = new Map<number, ProgramMatch[]>();
  for (const m of program.matches) slots.set(m.slot, [...(slots.get(m.slot) ?? []), m]);
  for (const [slot, list] of slots) {
    const playing = new Map<string, string>();
    for (const m of list) {
      for (const r of [m.home, m.away]) {
        const k = key(r);
        const other = playing.get(k);
        if (other) issues.push({ severity: 'error', code: 'TEAM_DOUBLE_BOOKED', matchId: m.id, message: `Créneau ${slot + 1} : ${k} joue dans ${other} et ${m.id}` });
        playing.set(k, m.id);
      }
    }
    const refereeing = new Map<string, string>();
    for (const m of list) {
      const options = flattenRef(m.referee);
      const free = options.filter((r) => !playing.has(key(r)));
      if (free.length === 0) {
        issues.push({ severity: 'error', code: 'REFEREE_PLAYING', matchId: m.id, message: `Créneau ${slot + 1} : l'arbitre de ${m.id} (${key(m.referee)}) joue dans ce créneau` });
      }
      if (m.referee.kind !== 'any') {
        const k = key(m.referee);
        const other = refereeing.get(k);
        if (other) issues.push({ severity: 'error', code: 'TEAM_DOUBLE_BOOKED', matchId: m.id, message: `Créneau ${slot + 1} : ${k} arbitre ${other} et ${m.id}` });
        refereeing.set(k, m.id);
      }
    }
  }

  // Avertissement : un arbitre qui vient de jouer fait perdre du temps (équipes désignées directement).
  for (const m of program.matches) {
    if (m.referee.kind === 'any') continue;
    const k = key(m.referee);
    const justPlayed = (slots.get(m.slot - 1) ?? []).some((x) => key(x.home) === k || key(x.away) === k);
    if (justPlayed) {
      issues.push({ severity: 'warning', code: 'REFEREE_JUST_PLAYED', matchId: m.id, message: `${m.id} : l'arbitre ${k} vient de jouer au créneau précédent` });
    }
  }

  // Phase de poule : chaque paire se rencontre le bon nombre de fois.
  for (const pool of program.pools) {
    const counts = new Map<string, number>();
    for (const m of program.matches) {
      if (m.stage !== 'pool' || m.home.kind !== 'pos' || m.away.kind !== 'pos' || m.home.pool !== pool.id) continue;
      const k = [m.home.n, m.away.n].sort((a, b) => a - b).join('-');
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    for (let i = 1; i <= pool.size; i++) {
      for (let j = i + 1; j <= pool.size; j++) {
        const n = counts.get(`${i}-${j}`) ?? 0;
        if (n !== program.poolRounds) {
          issues.push({ severity: 'error', code: 'POOL_PAIR_COUNT', message: `Poule ${pool.id} : ${i} contre ${j} joué ${n} fois au lieu de ${program.poolRounds}` });
        }
      }
    }
  }

  if (timing) {
    const maxPlay = timing.maxPlayMinutes ?? 60;
    const matchesMax = maxMatchesPerTeam(program);
    for (const [poolId, count] of matchesMax) {
      const minutes = count * 2 * timing.halfMinutes;
      if (minutes > maxPlay) {
        issues.push({ severity: 'error', code: 'PLAY_TIME_EXCEEDED', message: `Poule ${poolId} : jusqu'à ${count} matchs, soit ${minutes} min de jeu (maximum ${maxPlay})` });
      }
    }
    if (timing.windowMinutes !== undefined) {
      const needed = slotCount(program) * (2 * timing.halfMinutes + timing.transitionMinutes);
      if (needed > timing.windowMinutes) {
        issues.push({ severity: 'error', code: 'WINDOW_EXCEEDED', message: `Le programme demande ${needed} min pour ${timing.windowMinutes} min disponibles` });
      }
    }
  }
  return issues;
}

export function slotCount(program: Program): number {
  return program.matches.reduce((max, m) => Math.max(max, m.slot + 1), 0);
}

/**
 * Nombre maximal de matchs qu'une équipe de chaque poule peut jouer : ses matchs de poule plus
 * la plus longue suite de matchs de classement possible selon son rang.
 */
export function maxMatchesPerTeam(program: Program): Map<string, number> {
  const result = new Map<string, number>();
  const byRef = new Map<string, ProgramMatch[]>();
  for (const m of program.matches) {
    for (const r of [m.home, m.away]) byRef.set(key(r), [...(byRef.get(key(r)) ?? []), m]);
  }
  const memo = new Map<string, number>();
  const chain = (m: ProgramMatch): number => {
    const cached = memo.get(m.id);
    if (cached !== undefined) return cached;
    const next = [...byRef.get(`W:${m.id}`) ?? [], ...byRef.get(`L:${m.id}`) ?? []];
    const value = 1 + next.reduce((max, n) => Math.max(max, chain(n)), 0);
    memo.set(m.id, value);
    return value;
  };
  for (const pool of program.pools) {
    let poolMatches = 0;
    for (let n = 1; n <= pool.size; n++) {
      const count = (byRef.get(`${pool.id}.${n}`) ?? []).length;
      poolMatches = Math.max(poolMatches, count);
    }
    let placement = 0;
    for (let rank = 1; rank <= pool.size; rank++) {
      for (const m of byRef.get(`#${rank}:${pool.id}`) ?? []) placement = Math.max(placement, chain(m));
    }
    result.set(pool.id, poolMatches + placement);
  }
  return result;
}
