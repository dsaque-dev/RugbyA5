import type { Assignment, CategoryCode, Program, RuleSet, Side, TeamId } from '@rugby-a5/rules';

export interface TeamInfo {
  id: TeamId;
  name: string;
  /** Obligatoire en féria (grille de bonus). */
  category?: CategoryCode;
  club?: string;
  /** Code du club (saisi à l'inscription de l'équipe). */
  clubCode?: string;
}

/** Tout ce qui est décidé avant le tournoi : format, équipes, règles, horaires. */
export interface TournamentSetup {
  program: Program;
  assignment: Assignment;
  teams: readonly TeamInfo[];
  rules: RuleSet;
  halfMinutes: number;
  transitionMinutes: number;
  /** Heure du premier créneau, en minutes depuis minuit. */
  startMinutes: number;
}

interface Base {
  /** Identifiant unique de l'événement (ULID/UUID), pour dédoublonner à la synchronisation. */
  id: string;
  /** Horodatage ISO de la saisie. */
  at: string;
  /** Appareil ou utilisateur qui a saisi. */
  by?: string;
}

/** Journal en ajout seul : une correction est un nouvel événement, jamais une modification. */
/** Qui signe un match : le capitaine de l'équipe 1 (home), celui de l'équipe 2 (away), ou l'arbitre. */
/** Signataires d'un match : les deux capitaines et les deux arbitres (« referee » = arbitre 1, « referee2 » = arbitre 2). */
export type SignRole = 'home' | 'away' | 'referee' | 'referee2';

export type TournamentEvent = Base &
  (
    | { type: 'score_entered'; matchId: string; home: number; away: number }
    | { type: 'score_cleared'; matchId: string }
    | { type: 'forfeit_declared'; matchId: string; side: Side }
    | { type: 'forfeit_cleared'; matchId: string }
    | { type: 'sudden_death_won'; matchId: string; side: Side }
    /** Match signé : seul le repère est dans le journal (public), avec le score signé ; le tracé de la signature reste privé. */
    | { type: 'match_signed'; matchId: string; role: SignRole; home: number; away: number }
  );

export type MatchStatus = 'waiting' | 'ready' | 'needs_sudden_death' | 'played';

export interface MatchState {
  id: string;
  slot: number;
  field: number;
  stage: 'pool' | 'placement';
  /** Heure de début, en minutes depuis minuit. */
  startMinutes: number;
  status: MatchStatus;
  homeId?: TeamId;
  awayId?: TeamId;
  /** Arbitre connu, ou équipes possibles (référence « au choix »). */
  refereeIds: TeamId[];
  /** Score saisi (terrain), le cas échéant. */
  homeScore?: number;
  awayScore?: number;
  forfeit?: Side;
  /** Vainqueur et perdant une fois le match décidé. */
  winnerId?: TeamId;
  loserId?: TeamId;
  bySuddenDeath?: boolean;
  /** Féria, match qui ne mène à aucun autre match : égalité sur le score avec bonus = même place pour les deux équipes. */
  sharedPlace?: boolean;
  /** Signatures : « valid » si le score signé est le score actuel, « outdated » si le score a changé depuis. */
  signatures: Partial<Record<SignRole, 'valid' | 'outdated'>>;
  /** Résultat calculé par le moteur de règles (points, bonus). */
  result?: import('@rugby-a5/rules').MatchResult;
}

export interface PoolState {
  id: string;
  /** Tous les matchs de la poule sont joués. */
  complete: boolean;
  standings: import('@rugby-a5/rules').StandingRow[];
}

export interface TournamentState {
  matches: MatchState[];
  pools: PoolState[];
  /** Points à traiter par l'organisateur (égalités parfaites, scores incohérents). */
  warnings: string[];
}
