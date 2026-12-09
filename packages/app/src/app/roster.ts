import { cleanSheet, emptyPlayer, emptyReferee, isPassRugby, MAX_PLAYERS, normalizeLicence, REFEREES, type SheetData, type SheetPlayer } from './match-sheet';

export type RosterKind = 'player' | 'referee' | 'coach';

/** Une personne de l'effectif d'une équipe : se coche sur chaque feuille de match. */
export interface RosterEntry {
  id: string;
  team_id: string;
  kind: RosterKind;
  last_name: string;
  first_name: string;
  licence: string;
  minor: boolean;
  trained: boolean;
  qualification: '' | 'D' | 'ECF';
}

export type NewRosterEntry = Omit<RosterEntry, 'id' | 'team_id'>;

/** Clé d'une personne : sa licence (13 chiffres), sinon son nom (les Pass Rugby1 n'ont pas de numéro propre). */
export function personKey(p: { last_name: string; first_name: string; licence: string }): string {
  const n = normalizeLicence(p.licence);
  if (/^\d{13}$/.test(n)) return `l:${n}`;
  return `n:${p.last_name.trim().toLowerCase()}|${p.first_name.trim().toLowerCase()}`;
}

const entryOf = (kind: RosterKind, p: { last_name: string; first_name: string; licence: string }, extra: Partial<NewRosterEntry> = {}): NewRosterEntry => ({
  kind,
  last_name: p.last_name,
  first_name: p.first_name,
  licence: isPassRugby(p.licence) ? 'PASS RUGBY1' : normalizeLicence(p.licence),
  minor: false,
  trained: false,
  qualification: '',
  ...extra,
});

/** Les personnes saisies sur la feuille (joueurs, arbitres, entraîneur), prêtes à entrer dans l'effectif. */
export function rosterFromSheet(data: SheetData): NewRosterEntry[] {
  const c = cleanSheet(data);
  const out: NewRosterEntry[] = [
    ...c.players.map((p) => entryOf('player', p, { minor: !!p.minor })),
    ...c.referees.map((r) => entryOf('referee', r, { trained: !!r.trained })),
  ];
  if (c.coach.last_name || c.coach.first_name || c.coach.licence) out.push(entryOf('coach', c.coach, { qualification: c.coach.qualification }));
  return out;
}

/** Ce que la feuille contient et que l'effectif ne connaît pas encore. */
export function newRosterEntries(roster: readonly RosterEntry[], data: SheetData): NewRosterEntry[] {
  const known = new Set(roster.map((e) => `${e.kind}:${personKey(e)}`));
  return rosterFromSheet(data).filter((e) => !known.has(`${e.kind}:${personKey(e)}`));
}

const blank = (p: { last_name: string; first_name: string; licence: string }): boolean => !p.last_name.trim() && !p.first_name.trim() && !p.licence.trim();

export const isOnSheet = (players: readonly SheetPlayer[], e: { last_name: string; first_name: string; licence: string }): boolean => players.some((p) => !blank(p) && personKey(p) === personKey(e));

/** Coche ou décoche un joueur de l'effectif : il prend la première ligne vide, ou quitte la feuille. Refus au-delà de 11 joueurs. */
export function togglePlayer(players: readonly SheetPlayer[], e: RosterEntry): SheetPlayer[] {
  if (isOnSheet(players, e)) {
    const kept = players.filter((p) => blank(p) || personKey(p) !== personKey(e));
    return kept.length > 0 ? kept : [emptyPlayer()];
  }
  const filled = players.filter((p) => !blank(p));
  if (filled.length >= MAX_PLAYERS) return [...players];
  const p: SheetPlayer = { last_name: e.last_name, first_name: e.first_name, licence: e.licence, ...(e.minor ? { minor: true } : {}) };
  return [...filled, p];
}

/** Place un arbitre de l'effectif sur la première ligne d'arbitre vide (ou la dernière s'il n'y en a pas). */
export function pickReferee(referees: SheetData['referees'], e: RosterEntry): SheetData['referees'] {
  const list = referees.map((r) => ({ ...r }));
  while (list.length < REFEREES) list.push(emptyReferee());
  if (list.some((r) => !blank(r) && personKey(r) === personKey(e))) return list;
  const i = list.findIndex(blank);
  list[i >= 0 ? i : list.length - 1] = { last_name: e.last_name, first_name: e.first_name, licence: e.licence, ...(e.trained ? { trained: true } : {}) };
  return list;
}
