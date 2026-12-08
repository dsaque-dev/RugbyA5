export interface RegistrationEntry {
  id: string;
  clubId: string;
  /** Heure d'inscription fixée par le serveur : critère du « premier arrivé, premier servi ». */
  at: string;
}

/**
 * Choisit `size` équipes parmi les inscrites : d'abord une équipe par club (la première arrivée de chaque club),
 * puis les places restantes par ordre d'arrivée. Les autres passent en liste d'attente.
 */
export function proposeSelection(entries: readonly RegistrationEntry[], size: number): { accepted: string[]; waiting: string[] } {
  const byArrival = [...entries].sort((a, b) => a.at.localeCompare(b.at));
  const seen = new Set<string>();
  const firstOfClub: RegistrationEntry[] = [];
  const others: RegistrationEntry[] = [];
  for (const e of byArrival) {
    if (seen.has(e.clubId)) others.push(e);
    else {
      seen.add(e.clubId);
      firstOfClub.push(e);
    }
  }
  const kept = [...firstOfClub, ...others].slice(0, size);
  // Les clubs au complet gardent l'ordre d'arrivée même quand la première passe dépasse la taille.
  const accepted = new Set((firstOfClub.length >= size ? firstOfClub.slice(0, size) : kept).map((e) => e.id));
  return { accepted: byArrival.filter((e) => accepted.has(e.id)).map((e) => e.id), waiting: byArrival.filter((e) => !accepted.has(e.id)).map((e) => e.id) };
}

/** Tailles de tournoi possibles (nombre d'équipes d'un format) pour `count` inscrites : exacte si `count` en fait partie, sinon la plus grande qui tient. */
export function fittingSize(count: number, sizes: readonly number[]): { size: number | null; exact: boolean } {
  if (sizes.includes(count)) return { size: count, exact: true };
  const below = sizes.filter((s) => s < count).sort((a, b) => b - a)[0];
  return { size: below ?? null, exact: false };
}
