/** Tournois dont la date tombe dans les `days` prochains jours (aujourd'hui compris), du plus proche au plus lointain. */
export function upcomingTournaments<T extends { date: string }>(list: readonly T[], today: string, days = 7): T[] {
  const end = new Date(`${today}T12:00:00Z`);
  end.setUTCDate(end.getUTCDate() + days);
  const limit = end.toISOString().slice(0, 10);
  return list.filter((t) => t.date >= today && t.date <= limit).sort((a, b) => a.date.localeCompare(b.date));
}

export interface SheetToFill {
  tournamentId: string;
  teamId: string;
  teamName: string;
  date: string;
}

/** Feuilles de match que le responsable doit encore remplir : équipe inscrite à un tournoi à venir, feuille absente ou en brouillon. */
export function sheetsToFill(args: {
  userId: string | null;
  teams: readonly { id: string; name: string; managerId?: string }[];
  registrations: readonly { tournament_id: string; team_id: string; status: string }[];
  sheets: readonly { tournament_id: string; team_id: string; status: string }[];
  tournaments: readonly { id: string; date: string }[];
  today: string;
}): SheetToFill[] {
  if (!args.userId) return [];
  const mine = new Map(args.teams.filter((t) => t.managerId === args.userId).map((t) => [t.id, t.name]));
  const out: SheetToFill[] = [];
  for (const r of args.registrations) {
    const name = mine.get(r.team_id);
    const t = args.tournaments.find((x) => x.id === r.tournament_id);
    if (!name || !t || t.date < args.today || (r.status !== 'registered' && r.status !== 'accepted')) continue;
    const sheet = args.sheets.find((s) => s.tournament_id === r.tournament_id && s.team_id === r.team_id);
    if (!sheet || sheet.status === 'draft') out.push({ tournamentId: t.id, teamId: r.team_id, teamName: name, date: t.date });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}
