export interface RoleRow {
  role: string;
  tournament_id: string | null;
}

/** Libellés des rôles de l'utilisateur, du plus large au plus précis. Sans rôle particulier : visiteur connecté. */
export function roleLabels(roles: RoleRow[], managedTeams: number, representedClubs = 0): string[] {
  const labels: string[] = [];
  if (roles.some((r) => r.role === 'admin')) labels.push('Administrateur de la ligue');
  const count = (role: string) => new Set(roles.filter((r) => r.role === role).map((r) => r.tournament_id)).size;
  const plural = (n: number) => `${n} tournoi${n > 1 ? 's' : ''}`;
  if (count('organizer')) labels.push(`Club organisateur (${plural(count('organizer'))})`);
  if (count('scorer')) labels.push(`Table de marque (${plural(count('scorer'))})`);
  if (representedClubs > 0) labels.push(`Représentant de club (${representedClubs} club${representedClubs > 1 ? 's' : ''})`);
  if (managedTeams > 0) labels.push(`Responsable d'équipe (${managedTeams} équipe${managedTeams > 1 ? 's' : ''})`);
  return labels.length ? labels : ['Utilisateur connecté'];
}

/** Peut créer et saisir des tournois : administrateur, club organisateur ou table de marque. Il faut être connecté. */
export function canRunTournaments(signedIn: boolean, roles: readonly RoleRow[]): boolean {
  return signedIn && roles.some((r) => r.role === 'admin' || r.role === 'organizer' || r.role === 'scorer');
}

const ROLES_KEY = 'rugby-a5.roles';

export interface RoleStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** Garde les rôles du dernier chargement, pour que la saisie reste possible sans réseau le jour du tournoi. */
export function cacheRoles(storage: RoleStorage, userId: string, roles: readonly RoleRow[]): void {
  try {
    storage.setItem(ROLES_KEY, JSON.stringify({ userId, roles }));
  } catch {
    /* stockage plein ou indisponible : sans conséquence */
  }
}

/** Rôles gardés pour cet utilisateur ; vide pour un autre compte ou si rien n'est gardé. */
export function cachedRoles(storage: RoleStorage, userId: string): RoleRow[] {
  try {
    const saved = JSON.parse(storage.getItem(ROLES_KEY) ?? 'null') as { userId: string; roles: RoleRow[] } | null;
    return saved && saved.userId === userId && Array.isArray(saved.roles) ? saved.roles : [];
  } catch {
    return [];
  }
}

export function clearCachedRoles(storage: RoleStorage): void {
  try {
    storage.removeItem(ROLES_KEY);
  } catch {
    /* sans conséquence */
  }
}
