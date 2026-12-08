import { placementPlaces, type Program, type ProgramMatch, type TeamRef } from '@rugby-a5/rules';
import type { MatchState, TournamentSetup, TournamentState } from '@rugby-a5/tournament';
import { formatTime } from './formats';

export interface SheetRow {
  time: string;
  /** « POULE A » pour un match de poule ; « Finale », « Places 5 et 6 »… pour un match de classement. */
  category: string;
  duration: string;
  number: string;
  home: string;
  away: string;
  referee: string;
  placement: boolean;
  /** Première ligne de la phase de classement d'un terrain : titre « établissement des classements » au-dessus. */
  startsPlacement: boolean;
}

export interface Sheet {
  pools: { id: string; teams: { name: string; refereeing: number }[] }[];
  /** Phase finale : groupes d'équipes qui se rencontrent (haute / basse), désignées par leur rang de poule. */
  finals: { title: string; rows: { n: number; label: string; name: string; refereeing: number }[] }[];
  fields: { field: number; title: string; rows: SheetRow[] }[];
}

/** Libellé d'une référence d'équipe : « 1PA » (1er de la poule A), « Vqr M7T1 », « Prdt M7T1 », « A ou B ». */
export function refLabel(ref: TeamRef, nameOf: (pos: string) => string): string {
  switch (ref.kind) {
    case 'pos':
      return nameOf(`${ref.pool}.${ref.n}`);
    case 'rank':
      return `${ref.rank}P${ref.pool}`;
    case 'winner':
      return `Vqr ${ref.match}`;
    case 'loser':
      return `Prdt ${ref.match}`;
    case 'any':
      return ref.refs.map((r) => refLabel(r, nameOf)).join(' ou ');
  }
}

/** Composantes connexes des matchs de classement : les matchs liés par « vainqueur / perdant de » forment un groupe. */
function placementGroups(program: Program): ProgramMatch[][] {
  const placement = program.matches.filter((m) => m.stage === 'placement');
  const parent = new Map(placement.map((m) => [m.id, m.id]));
  const find = (x: string): string => (parent.get(x) === x ? x : find(parent.get(x)!));
  for (const m of placement) {
    for (const r of [m.home, m.away]) {
      if ((r.kind === 'winner' || r.kind === 'loser') && parent.has(r.match)) parent.set(find(m.id), find(r.match));
    }
  }
  const groups = new Map<string, ProgramMatch[]>();
  for (const m of placement) groups.set(find(m.id), [...(groups.get(find(m.id)) ?? []), m]);
  return [...groups.values()];
}

function leafRanks(matches: readonly ProgramMatch[]): { rank: number; pool: string }[] {
  const out = new Map<string, { rank: number; pool: string }>();
  for (const m of matches) {
    for (const r of [m.home, m.away]) if (r.kind === 'rank') out.set(`${r.rank}${r.pool}`, { rank: r.rank, pool: r.pool });
  }
  return [...out.values()].sort((a, b) => a.rank - b.rank || a.pool.localeCompare(b.pool));
}

/** Contenu de la feuille « programme sportif » de la ligue : poules, phase finale et tableau des matchs par terrain. */
export function buildSheet(setup: TournamentSetup, state: TournamentState): Sheet {
  const { program } = setup;
  const names = new Map(setup.teams.map((t) => [t.id, t.name]));
  const posName = (pos: string) => (setup.assignment[pos] ? (names.get(setup.assignment[pos]!) ?? pos) : pos);
  const byId = new Map(state.matches.map((m) => [m.id, m]));
  const duration = `2x${setup.halfMinutes}min`;

  // Nombre de matchs arbitrés par équipe (arbitre connu, pas « au choix »).
  const refereed = new Map<string, number>();
  for (const m of state.matches) if (m.refereeIds.length === 1) refereed.set(m.refereeIds[0]!, (refereed.get(m.refereeIds[0]!) ?? 0) + 1);

  const pools = program.pools.map((p) => ({
    id: p.id,
    teams: Array.from({ length: p.size }, (_, i) => {
      const id = setup.assignment[`${p.id}.${i + 1}`];
      return { name: id ? (names.get(id) ?? id) : `${p.id}.${i + 1}`, refereeing: id ? (refereed.get(id) ?? 0) : 0 };
    }),
  }));

  // Phase finale : un groupe par ensemble de matchs de classement liés ; le groupe qui joue les meilleures places d'abord.
  const places = placementPlaces(program);
  const lo = (g: ProgramMatch[]) => Math.min(...g.map((m) => places.get(m.id)?.lo ?? 99));
  const groups = placementGroups(program).sort((a, b) => lo(a) - lo(b));
  const finals = groups.map((g, i) => {
    const hi = Math.max(...g.map((m) => places.get(m.id)?.hi ?? 0));
    const title = groups.length === 2 ? (i === 0 ? 'HAUTE' : 'BASSE') : groups.length === 1 ? 'PHASE FINALE' : `PLACES ${lo(g)} À ${hi}`;
    const rows = leafRanks(g).map((r, n) => {
      const refMatches = g.filter((m) => [m.home, m.away].some((x) => x.kind === 'rank' && x.rank === r.rank && x.pool === r.pool));
      const resolved = refMatches
        .map((m) => {
          const st = byId.get(m.id);
          const isHome = m.home.kind === 'rank' && m.home.rank === r.rank && m.home.pool === r.pool;
          return isHome ? st?.homeId : st?.awayId;
        })
        .find((id) => id !== undefined);
      const refereeing = g.filter((m) => m.referee.kind === 'rank' && m.referee.rank === r.rank && m.referee.pool === r.pool).length;
      return { n: n + 1, label: `${r.rank}P${r.pool}`, name: resolved ? (names.get(resolved) ?? '') : '', refereeing };
    });
    return { title, rows };
  });

  // Libellé d'un match de classement : demi-finale haute / basse, places 5 et 6, finale, petite finale.
  const semiLos = [...new Set([...places.values()].filter((p) => !p.decidesPlaces).map((p) => p.lo))].sort((a, b) => a - b);
  const placeLabel = (m: ProgramMatch): string => {
    const p = places.get(m.id);
    if (!p) return 'Classement';
    if (!p.decidesPlaces) return semiLos.length === 2 ? `1/2 finale ${p.lo === semiLos[0] ? 'Haute' : 'Basse'}` : `1/2 finale · places ${p.lo} à ${p.hi}`;
    if (p.lo === 1) return 'Finale';
    if (p.lo === 3 && p.hi === 4) return 'Petite finale';
    return p.hi - p.lo === 1 ? `Places ${p.lo} et ${p.hi}` : `Places ${p.lo} à ${p.hi}`;
  };

  const teamOrRef = (id: string | undefined, ref: TeamRef) => (id ? (names.get(id) ?? id) : refLabel(ref, posName));

  const fields = Array.from({ length: program.fields }, (_, f) => f + 1).map((field) => {
    const matches = program.matches.filter((m) => m.field === field).sort((a, b) => a.slot - b.slot);
    const poolIds = [...new Set(matches.filter((m) => m.stage === 'pool' && m.home.kind === 'pos').map((m) => (m.home as { pool: string }).pool))];
    const title = `${poolIds.length === 1 ? `POULE ${poolIds[0]} - ` : ''}Terrain ${field}`;
    let seenPlacement = false;
    const rows = matches.map((m): SheetRow => {
      const st: MatchState | undefined = byId.get(m.id);
      const placement = m.stage === 'placement';
      const startsPlacement = placement && !seenPlacement;
      if (placement) seenPlacement = true;
      const referee = st && st.refereeIds.length > 0 ? st.refereeIds.map((id) => names.get(id) ?? id).join(' ou ') : refLabel(m.referee, posName);
      return {
        time: formatTime(st?.startMinutes ?? setup.startMinutes),
        category: placement ? placeLabel(m) : m.home.kind === 'pos' ? `POULE ${m.home.pool}` : '',
        duration,
        number: m.id.replace(/^M(\d+).*$/, '$1'),
        home: teamOrRef(st?.homeId, m.home),
        away: teamOrRef(st?.awayId, m.away),
        referee,
        placement,
        startsPlacement,
      };
    });
    return { field, title, rows };
  });

  return { pools, finals, fields };
}
