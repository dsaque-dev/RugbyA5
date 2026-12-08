export interface SheetPlayer {
  last_name: string;
  first_name: string;
  /** Numéro de licence FFR : 13 chiffres, le premier donne le sexe (1 homme, 2 femme). */
  licence: string;
}

export type Sex = 'M' | 'F';

export const emptyPlayer = (): SheetPlayer => ({ last_name: '', first_name: '', licence: '' });

/** Retire les espaces d'un numéro de licence. */
export const normalizeLicence = (licence: string): string => licence.replace(/\s+/g, '');

export const isLicence = (licence: string): boolean => /^\d{13}$/.test(normalizeLicence(licence));

/** Sexe déduit du numéro de licence : 1 pour un homme, 2 pour une femme ; inconnu si le numéro n'est pas valide. */
export function sexFromLicence(licence: string): Sex | undefined {
  const n = normalizeLicence(licence);
  if (!isLicence(n)) return undefined;
  return n[0] === '1' ? 'M' : n[0] === '2' ? 'F' : undefined;
}

/** Retire les lignes vides, enlève les espaces superflus. */
export function cleanPlayers(players: readonly SheetPlayer[]): SheetPlayer[] {
  return players
    .map((p) => ({ last_name: p.last_name.trim(), first_name: p.first_name.trim(), licence: normalizeLicence(p.licence) }))
    .filter((p) => p.last_name || p.first_name || p.licence);
}

const MIXED = new Set(['MIXTE', 'M35', 'M50']);
const name = (p: SheetPlayer) => `${p.first_name} ${p.last_name}`.trim() || 'Joueur sans nom';

/**
 * Alertes sur une feuille (jamais bloquantes) : licence invalide ou en double,
 * mixte sans deux joueuses, open féminin avec un licencié masculin.
 */
export function sheetWarnings(category: string, players: readonly SheetPlayer[]): string[] {
  const list = cleanPlayers(players);
  const warnings: string[] = [];
  for (const p of list) {
    if (!p.last_name || !p.first_name) warnings.push(`Nom ou prénom manquant (${name(p)}).`);
    if (!p.licence) warnings.push(`Licence manquante : ${name(p)}.`);
    else if (!isLicence(p.licence)) warnings.push(`Licence de ${name(p)} : 13 chiffres attendus.`);
  }
  const seen = new Set<string>();
  for (const p of list) {
    if (!isLicence(p.licence)) continue;
    if (seen.has(p.licence)) warnings.push(`Licence en double : ${p.licence} (${name(p)}).`);
    seen.add(p.licence);
  }
  if (MIXED.has(category)) {
    const women = list.filter((p) => sexFromLicence(p.licence) === 'F').length;
    const unknown = list.filter((p) => sexFromLicence(p.licence) === undefined).length;
    if (women < 2) warnings.push(`Mixte : au moins deux joueuses attendues (${women} trouvée${women > 1 ? 's' : ''}${unknown ? `, ${unknown} licence${unknown > 1 ? 's' : ''} sans sexe connu` : ''}).`);
  }
  if (category === 'OPEN_F') {
    for (const p of list) if (sexFromLicence(p.licence) === 'M') warnings.push(`Open féminin : ${name(p)} a une licence masculine.`);
  }
  return warnings;
}

export const SHEET_STATUS: Record<string, string> = { draft: 'Brouillon', submitted: 'Envoyée', verified: 'Vérifiée' };
