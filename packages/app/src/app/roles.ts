export interface RoleRow {
  role: string;
  tournament_id: string | null;
}

/** Libellés des rôles de l'utilisateur, du plus large au plus précis. Sans rôle particulier : visiteur connecté. */
export function roleLabels(roles: RoleRow[], managedTeams: number): string[] {
  const labels: string[] = [];
  if (roles.some((r) => r.role === 'admin')) labels.push('Administrateur de la ligue');
  const count = (role: string) => new Set(roles.filter((r) => r.role === role).map((r) => r.tournament_id)).size;
  const plural = (n: number) => `${n} tournoi${n > 1 ? 's' : ''}`;
  if (count('organizer')) labels.push(`Club organisateur (${plural(count('organizer'))})`);
  if (count('scorer')) labels.push(`Table de marque (${plural(count('scorer'))})`);
  if (managedTeams > 0) labels.push(`Responsable d'équipe (${managedTeams} équipe${managedTeams > 1 ? 's' : ''})`);
  return labels.length ? labels : ['Utilisateur connecté'];
}
