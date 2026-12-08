import {
  computeMatch,
  computeStandings,
  flattenRef,
  formatRef,
  resolvePlacementMatch,
  slotStartMinutes,
  type MatchInput,
  type MatchResult,
  type ProgramMatch,
  type Side,
  type TeamId,
  type TeamRef,
} from '@rugby-a5/rules';
import type { MatchState, PoolState, SignRole, TeamInfo, TournamentEvent, TournamentSetup, TournamentState } from './types.js';

interface MatchInputs {
  score?: { home: number; away: number };
  forfeit?: Side;
  suddenDeath?: Side;
  /** Score signé, par signataire. */
  signed?: Partial<Record<SignRole, { home: number; away: number }>>;
}

/** Rejoue le journal : pour chaque match, le dernier événement de chaque sorte l'emporte. */
function collect(events: readonly TournamentEvent[], matchIds: ReadonlySet<string>): Map<string, MatchInputs> {
  const byMatch = new Map<string, MatchInputs>();
  const seen = new Set<string>();
  for (const e of events) {
    if (seen.has(e.id)) continue; // même événement reçu deux fois (synchronisation)
    seen.add(e.id);
    if (!matchIds.has(e.matchId)) continue;
    const cur = byMatch.get(e.matchId) ?? {};
    switch (e.type) {
      case 'score_entered':
        cur.score = { home: e.home, away: e.away };
        delete cur.suddenDeath;
        break;
      case 'score_cleared':
        delete cur.score;
        delete cur.suddenDeath;
        break;
      case 'forfeit_declared':
        cur.forfeit = e.side;
        break;
      case 'forfeit_cleared':
        delete cur.forfeit;
        break;
      case 'sudden_death_won':
        cur.suddenDeath = e.side;
        break;
      case 'match_signed':
        cur.signed = { ...cur.signed, [e.role]: { home: e.home, away: e.away } };
        break;
    }
    byMatch.set(e.matchId, cur);
  }
  return byMatch;
}

/**
 * État du tournoi à partir de sa configuration et de son journal d'événements.
 * Fonction pure : le même journal donne toujours le même état, quel que soit l'appareil.
 */
export function projectTournament(setup: TournamentSetup, events: readonly TournamentEvent[]): TournamentState {
  const { program, rules } = setup;
  const teamById = new Map<TeamId, TeamInfo>(setup.teams.map((t) => [t.id, t]));
  const inputs = collect(events, new Set(program.matches.map((m) => m.id)));
  const warnings: string[] = [];

  const states = new Map<string, MatchState>();
  const poolResults = new Map<string, MatchResult[]>();
  const poolPlayed = new Map<string, number>();

  // Un match « alimente » la suite quand son vainqueur ou son perdant joue un autre match.
  const feeds = new Set<string>();
  for (const m of program.matches) {
    for (const r of [m.home, m.away]) if (r.kind === 'winner' || r.kind === 'loser') feeds.add(r.match);
  }

  const sorted = [...program.matches].sort((a, b) => a.slot - b.slot || a.field - b.field);

  // Classement de chaque poule à partir des matchs joués au moment de l'appel.
  const standingsOf = (poolId: string) => {
    const pool = program.pools.find((p) => p.id === poolId)!;
    const ids = Array.from({ length: pool.size }, (_, k) => setup.assignment[`${poolId}.${k + 1}`]).filter((t): t is TeamId => !!t);
    return computeStandings(ids, poolResults.get(poolId) ?? []);
  };
  const poolComplete = (poolId: string) => {
    const total = program.matches.filter((m) => m.stage === 'pool' && m.home.kind === 'pos' && m.home.pool === poolId).length;
    return (poolPlayed.get(poolId) ?? 0) === total;
  };

  const resolve = (ref: TeamRef): TeamId | undefined => {
    switch (ref.kind) {
      case 'pos':
        return setup.assignment[formatRef(ref)];
      case 'rank': {
        if (!poolComplete(ref.pool)) return undefined;
        return standingsOf(ref.pool)[ref.rank - 1]?.teamId;
      }
      case 'winner':
        return states.get(ref.match)?.winnerId;
      case 'loser':
        return states.get(ref.match)?.loserId;
      case 'any':
        return undefined;
    }
  };

  const side = (id: TeamId, score?: number) => {
    const info = teamById.get(id);
    return { teamId: id, ...(info?.category ? { category: info.category } : {}), ...(score !== undefined ? { score } : {}) };
  };

  for (const m of sorted) {
    const homeId = resolve(m.home);
    const awayId = resolve(m.away);
    const refereeIds = flattenRef(m.referee).map(resolve).filter((t): t is TeamId => t !== undefined);
    const inp = inputs.get(m.id) ?? {};
    const state: MatchState = {
      id: m.id,
      slot: m.slot,
      field: m.field,
      stage: m.stage,
      startMinutes: slotStartMinutes(setup.startMinutes, m.slot, setup.halfMinutes, setup.transitionMinutes),
      status: homeId && awayId ? 'ready' : 'waiting',
      refereeIds,
      signatures: {},
      ...(homeId ? { homeId } : {}),
      ...(awayId ? { awayId } : {}),
    };
    states.set(m.id, state);
    for (const [role, signed] of Object.entries(inp.signed ?? {}) as [SignRole, { home: number; away: number }][]) {
      state.signatures[role] = inp.score && inp.score.home === signed.home && inp.score.away === signed.away ? 'valid' : 'outdated';
    }
    if (!homeId || !awayId) continue;

    if (inp.score) {
      state.homeScore = inp.score.home;
      state.awayScore = inp.score.away;
    }
    if (inp.forfeit) state.forfeit = inp.forfeit;
    const played = inp.forfeit !== undefined || inp.score !== undefined;
    if (!played) continue;

    const input: MatchInput = {
      home: side(homeId, inp.score?.home ?? 0),
      away: side(awayId, inp.score?.away ?? 0),
      ...(inp.forfeit ? { forfeit: inp.forfeit } : {}),
    };

    try {
      if (m.stage === 'pool') {
        const result = computeMatch(rules, input);
        if (!result) continue;
        state.result = result;
        state.status = 'played';
        if (result.winner) {
          state.winnerId = result[result.winner].teamId;
          state.loserId = result[result.winner === 'home' ? 'away' : 'home'].teamId;
        }
        const poolId = (m.home as { pool: string }).pool;
        poolResults.set(poolId, [...(poolResults.get(poolId) ?? []), result]);
        poolPlayed.set(poolId, (poolPlayed.get(poolId) ?? 0) + 1);
      } else {
        // Égalité sur le score avec bonus : mort subite, sauf en féria pour un match qui ne mène à rien d'autre
        // (même place pour les deux équipes).
        const effective = feeds.has(m.id) ? { ...rules, placementTie: 'sudden_death' as const } : rules;
        const outcome = resolvePlacementMatch(effective, input, inp.suddenDeath);
        if (!outcome) continue;
        state.result = outcome.result;
        if (outcome.status === 'decided') {
          state.status = 'played';
          state.winnerId = outcome.winnerId;
          state.loserId = outcome.loserId;
          state.bySuddenDeath = outcome.bySuddenDeath;
        } else if (outcome.status === 'needs_sudden_death') {
          state.status = 'needs_sudden_death';
        } else {
          state.status = 'played';
          state.sharedPlace = true;
        }
      }
    } catch (err) {
      warnings.push(`${m.id} : ${(err as Error).message}`);
      state.status = 'ready';
    }
  }

  const pools: PoolState[] = program.pools.map((p) => {
    const standings = standingsOf(p.id);
    const complete = poolComplete(p.id);
    if (complete && standings.some((s) => s.tied)) {
      warnings.push(`Poule ${p.id} : égalité parfaite entre équipes, règle de la ligue à appliquer à la main`);
    }
    return { id: p.id, complete, standings };
  });

  return { matches: sorted.map((m: ProgramMatch) => states.get(m.id)!), pools, warnings };
}

/** Prochains matchs à jouer : prêts et non joués, du créneau le plus proche. */
export function nextMatches(state: TournamentState): MatchState[] {
  const open = state.matches.filter((m) => m.status === 'ready' || m.status === 'needs_sudden_death');
  if (open.length === 0) return [];
  const first = Math.min(...open.map((m) => m.slot));
  return open.filter((m) => m.slot === first);
}
