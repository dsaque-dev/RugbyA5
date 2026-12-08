export interface SheetPlayer {
  last_name: string;
  first_name: string;
  /** Numéro de licence FFR AAAAMMS + 6 chiffres (année et mois de naissance, sexe : 1 homme, 2 femme) ou « PASS RUGBY1 ». */
  licence: string;
  /** Mineur(e) : 2 au maximum par feuille. */
  minor?: boolean;
  captain?: boolean;
}

export interface SheetReferee {
  last_name: string;
  first_name: string;
  licence: string;
  /** Arbitre formé(e). */
  trained?: boolean;
}

export interface SheetCoach {
  last_name: string;
  first_name: string;
  licence: string;
  /** D : diplômé(e) ; ECF : en cours de formation. */
  qualification: '' | 'D' | 'ECF';
}

export interface SheetData {
  players: SheetPlayer[];
  referees: SheetReferee[];
  coach: SheetCoach;
}

export type Sex = 'M' | 'F';

export const MAX_PLAYERS = 11;
export const MAX_MINORS = 2;
export const REFEREES = 2;

export const emptyPlayer = (): SheetPlayer => ({ last_name: '', first_name: '', licence: '' });
export const emptyReferee = (): SheetReferee => ({ last_name: '', first_name: '', licence: '' });
export const emptyCoach = (): SheetCoach => ({ last_name: '', first_name: '', licence: '', qualification: '' });
export const emptySheet = (): SheetData => ({ players: [emptyPlayer()], referees: [emptyReferee(), emptyReferee()], coach: emptyCoach() });

/** Retire les espaces d'un numéro de licence. */
export const normalizeLicence = (licence: string): string => licence.replace(/\s+/g, '');

export const isPassRugby = (licence: string): boolean => /^pass\s*rugby\s*1$/i.test(licence.trim());

/** 13 chiffres, ou un Pass Rugby1. */
export const isLicence = (licence: string): boolean => /^\d{13}$/.test(normalizeLicence(licence)) || isPassRugby(licence);

/** Naissance lue dans le numéro de licence (AAAAMM) ; undefined pour un Pass Rugby1 ou un numéro invalide. */
export function birthFromLicence(licence: string): { year: number; month: number } | undefined {
  const n = normalizeLicence(licence);
  if (!/^\d{13}$/.test(n)) return undefined;
  return { year: Number(n.slice(0, 4)), month: Number(n.slice(4, 6)) };
}

/** Sexe lu dans le numéro de licence AAAAMMS + 6 chiffres : le 7e chiffre, 1 pour un homme, 2 pour une femme ; inconnu pour un Pass Rugby1 ou un numéro invalide. */
export function sexFromLicence(licence: string): Sex | undefined {
  const n = normalizeLicence(licence);
  if (!/^\d{13}$/.test(n)) return undefined;
  return n[6] === '1' ? 'M' : n[6] === '2' ? 'F' : undefined;
}

/** Numéro à 13 chiffres dont le mois (01 à 12) ou le sexe (1 ou 2) n'est pas plausible : probable faute de frappe. */
export function licenceLooksWrong(licence: string): boolean {
  const n = normalizeLicence(licence);
  if (!/^\d{13}$/.test(n)) return false;
  const month = Number(n.slice(4, 6));
  return month < 1 || month > 12 || (n[6] !== '1' && n[6] !== '2');
}

const trim = (v: string): string => v.trim();
const licenceOf = (v: string): string => (isPassRugby(v) ? 'PASS RUGBY1' : normalizeLicence(v));
const filled = (p: { last_name: string; first_name: string; licence: string }): boolean => !!(p.last_name.trim() || p.first_name.trim() || p.licence.trim());

/** Retire les lignes vides, enlève les espaces superflus. */
export function cleanPlayers(players: readonly SheetPlayer[]): SheetPlayer[] {
  return players
    .map((p) => ({ last_name: trim(p.last_name), first_name: trim(p.first_name), licence: licenceOf(p.licence), ...(p.minor ? { minor: true } : {}), ...(p.captain ? { captain: true } : {}) }))
    .filter(filled);
}

export function cleanReferees(referees: readonly SheetReferee[]): SheetReferee[] {
  return referees.map((p) => ({ last_name: trim(p.last_name), first_name: trim(p.first_name), licence: licenceOf(p.licence), ...(p.trained ? { trained: true } : {}) })).filter(filled);
}

export function cleanCoach(c: SheetCoach): SheetCoach {
  return { last_name: trim(c.last_name), first_name: trim(c.first_name), licence: licenceOf(c.licence), qualification: c.qualification };
}

export function cleanSheet(d: SheetData): SheetData {
  return { players: cleanPlayers(d.players), referees: cleanReferees(d.referees), coach: cleanCoach(d.coach) };
}

/**
 * Majorité à la date du tournoi d'après l'année et le mois de naissance lus dans la licence (le jour est inconnu) :
 * 'minor' ou 'adult' quand c'est certain, undefined le mois des 18 ans.
 */
export function ageStatus(licence: string, tournamentDate: string): 'minor' | 'adult' | undefined {
  const birth = birthFromLicence(licence);
  if (!birth) return undefined;
  const birthIndex = birth.year * 12 + birth.month;
  const limit = (Number(tournamentDate.slice(0, 4)) - 18) * 12 + Number(tournamentDate.slice(5, 7));
  return birthIndex > limit ? 'minor' : birthIndex < limit ? 'adult' : undefined;
}

const MIXED = new Set(['MIXTE', 'M35', 'M50']);
const name = (p: { last_name: string; first_name: string }) => `${p.first_name} ${p.last_name}`.trim() || 'Sans nom';

/** Date limite des Pass Rugby : 30 octobre de l'année où commence la saison (septembre à décembre : cette année, sinon la précédente). */
export function passRugbyDeadline(tournamentDate: string): string {
  const y = Number(tournamentDate.slice(0, 4));
  const m = Number(tournamentDate.slice(5, 7));
  return `${m >= 9 ? y : y - 1}-10-30`;
}

function personWarnings(role: string, p: { last_name: string; first_name: string; licence: string }): string[] {
  const out: string[] = [];
  if (!p.last_name || !p.first_name) out.push(`${role} : nom ou prénom manquant (${name(p)}).`);
  if (!p.licence) out.push(`${role} : licence manquante (${name(p)}).`);
  else if (!isLicence(p.licence)) out.push(`${role} : licence de ${name(p)} : 13 chiffres ou PASS RUGBY1 attendus.`);
  else if (licenceLooksWrong(p.licence)) out.push(`${role} : licence de ${name(p)} : mois de naissance (5e et 6e chiffres) ou sexe (7e chiffre, 1 ou 2) incohérent.`);
  return out;
}

/**
 * Alertes sur une feuille (jamais bloquantes) : 11 joueurs et 2 mineurs au maximum, licences, Pass Rugby1 (un seul après le 30 octobre, joueurs seulement),
 * 2 arbitres et 1 entraîneur, mixte sans deux joueuses, open féminin avec une licence masculine.
 */
export function sheetWarnings(category: string, data: SheetData, tournamentDate?: string): string[] {
  const players = cleanPlayers(data.players);
  const referees = cleanReferees(data.referees);
  const coach = cleanCoach(data.coach);
  const warnings: string[] = [];

  if (players.length > MAX_PLAYERS) warnings.push(`${MAX_PLAYERS} joueurs au maximum, capitaine compris (${players.length} saisis).`);
  const minors = players.filter((p) => p.minor).length;
  if (minors > MAX_MINORS) warnings.push(`${MAX_MINORS} mineurs au maximum (${minors} saisis).`);
  const captains = players.filter((p) => p.captain).length;
  if (players.length > 0 && captains === 0) warnings.push('Aucun capitaine désigné.');
  if (captains > 1) warnings.push('Un seul capitaine par équipe.');

  for (const p of players) warnings.push(...personWarnings('Joueur', p));
  for (const p of referees) warnings.push(...personWarnings('Arbitre', p));
  if (referees.length < REFEREES) warnings.push(`${REFEREES} arbitres doivent être mentionnés (${referees.length} saisi${referees.length > 1 ? 's' : ''}).`);
  if (!filled(coach)) warnings.push('1 entraîneur doit être mentionné.');
  else warnings.push(...personWarnings('Entraîneur', coach));

  const seen = new Set<string>();
  for (const p of players) {
    if (!/^\d{13}$/.test(p.licence)) continue;
    if (seen.has(p.licence)) warnings.push(`Licence en double : ${p.licence} (${name(p)}).`);
    seen.add(p.licence);
  }

  if (tournamentDate) {
    for (const p of players) {
      const age = ageStatus(p.licence, tournamentDate);
      const born = birthFromLicence(p.licence);
      if (!age || !born) continue;
      const when = `${String(born.month).padStart(2, '0')}/${born.year}`;
      if (age === 'minor' && !p.minor) warnings.push(`${name(p)} est mineur(e) (né(e) en ${when}) : à cocher « mineur(e) ».`);
      if (age === 'adult' && p.minor) warnings.push(`${name(p)} est coché(e) mineur(e) mais né(e) en ${when} : majeur(e) à la date du tournoi.`);
    }
  }

  const passes = players.filter((p) => isPassRugby(p.licence)).length;
  if (tournamentDate && tournamentDate > passRugbyDeadline(tournamentDate)) {
    if (passes > 1) warnings.push(`Après le 30 octobre, un seul Pass Rugby1 par feuille (${passes} saisis).`);
    if ([...referees, coach].some((p) => isPassRugby(p.licence))) warnings.push('Après le 30 octobre, le Pass Rugby1 est réservé aux joueurs et joueuses.');
  }

  if (MIXED.has(category)) {
    const women = players.filter((p) => sexFromLicence(p.licence) === 'F').length;
    const unknown = players.filter((p) => sexFromLicence(p.licence) === undefined).length;
    if (women < 2) warnings.push(`Mixte : au moins deux joueuses attendues (${women} trouvée${women > 1 ? 's' : ''}${unknown ? `, ${unknown} licence${unknown > 1 ? 's' : ''} sans sexe connu` : ''}).`);
  }
  if (category === 'OPEN_F') {
    for (const p of players) if (sexFromLicence(p.licence) === 'M') warnings.push(`Open féminin : ${name(p)} a une licence masculine.`);
  }
  return warnings;
}

export const SHEET_STATUS: Record<string, string> = { draft: 'Brouillon', submitted: 'Envoyée', verified: 'Vérifiée' };
