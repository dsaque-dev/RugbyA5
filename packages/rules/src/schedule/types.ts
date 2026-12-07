import type { TeamId } from '../types.js';

/**
 * Référence à une équipe dans un programme.
 *  - pos   : place dans une poule avant le tirage des matchs (A.1, P2.3)
 *  - rank  : équipe classée n-ième d'une poule à la fin de la phase de poule (#1:A)
 *  - winner / loser : vainqueur ou perdant d'un match du programme (W:M7T1)
 *  - any   : au choix parmi plusieurs références, pour un arbitre (any(#3:A|#3:B))
 */
export type TeamRef =
  | { kind: 'pos'; pool: string; n: number }
  | { kind: 'rank'; pool: string; rank: number }
  | { kind: 'winner' | 'loser'; match: string }
  | { kind: 'any'; refs: TeamRef[] };

export type MatchStage = 'pool' | 'placement';

/** Un match d'un programme. `slot` = créneau (0 = premier), `field` = terrain (1 = T1). */
export interface ProgramMatch {
  id: string;
  slot: number;
  field: number;
  stage: MatchStage;
  home: TeamRef;
  away: TeamRef;
  referee: TeamRef;
}

export interface PoolSpec {
  id: string;
  size: number;
}

/** Un programme : le tableau de matchs d'un tournoi, avec ses poules. */
export interface Program {
  pools: PoolSpec[];
  /** Nombre de terrains. */
  fields: number;
  /** Nombre de fois où chaque paire d'une poule se rencontre (2 pour 3 équipes). */
  poolRounds: number;
  matches: ProgramMatch[];
}

/** Modèle de format de la ligue, avant affectation des équipes. */
export interface FormatTemplate {
  key: string;
  label: string;
  teams: number;
  fields: number;
  /** Poule(s) du format ; programme complet dans `program`. */
  program: Program;
  /** true si tout le modèle provient des fichiers de la ligue ; false si une partie reste à confirmer. */
  confirmed: boolean;
  note?: string;
}

/** Affectation des équipes : place de poule ("A.1") vers identifiant d'équipe. */
export type Assignment = Readonly<Record<string, TeamId>>;

export type IssueSeverity = 'error' | 'warning';

export type IssueCode =
  | 'UNKNOWN_POSITION'
  | 'UNKNOWN_MATCH_REF'
  | 'FORWARD_REF'
  | 'RANK_BEFORE_POOL_END'
  | 'FIELD_OUT_OF_RANGE'
  | 'DUPLICATE_MATCH_ID'
  | 'SAME_TEAM_TWICE'
  | 'TEAM_DOUBLE_BOOKED'
  | 'REFEREE_PLAYING'
  | 'REFEREE_JUST_PLAYED'
  | 'POOL_PAIR_COUNT'
  | 'PLAY_TIME_EXCEEDED'
  | 'WINDOW_EXCEEDED';

export interface Issue {
  severity: IssueSeverity;
  code: IssueCode;
  message: string;
  matchId?: string;
}

export interface TimingOptions {
  /** Durée d'une mi-temps, en minutes. */
  halfMinutes: number;
  /** Temps entre deux matchs d'un même terrain, en minutes. */
  transitionMinutes: number;
  /** Temps de jeu maximal par équipe et par demi-journée (défaut 60). */
  maxPlayMinutes?: number;
  /** Durée de la plage horaire du tournoi, si connue. */
  windowMinutes?: number;
}
