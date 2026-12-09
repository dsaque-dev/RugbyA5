import { registrationOpen } from './account.service';

/** État unique d'un tournoi, de l'attribution à la fin. */
export type Phase = 'to_assign' | 'assigned' | 'registration_open' | 'registration_closed' | 'teams_selected' | 'program_ready' | 'running' | 'to_close' | 'done';

export const PHASE_LABEL: Record<Phase, string> = {
  to_assign: 'À attribuer',
  assigned: 'Attribué',
  registration_open: 'Inscriptions ouvertes',
  registration_closed: 'Inscriptions closes',
  teams_selected: 'Équipes retenues',
  program_ready: 'Programme prêt',
  running: 'En cours',
  to_close: 'À clôturer',
  done: 'Terminé',
};

export interface PhaseInput {
  hasClub: boolean;
  registration_opens_at: string | null;
  registration_closes_at: string | null;
  /** Équipes retenues (sélection faite) : inconnu du public, donc 0. */
  keptTeams: number;
  /** Programme composé et publié. */
  hasProgram: boolean;
  date: string;
  closedAt: string | null;
}

/** Déduit l'état du tournoi de ce que l'on sait de lui ; sans les inscriptions (visiteur), les états intermédiaires sont simplement sautés. */
export function tournamentPhase(t: PhaseInput, today: string, now = new Date()): Phase {
  if (t.closedAt) return 'done';
  if (t.hasProgram) return t.date > today ? 'program_ready' : t.date === today ? 'running' : 'to_close';
  if (t.keptTeams > 0) return 'teams_selected';
  if (registrationOpen(t, now)) return 'registration_open';
  if (t.registration_closes_at && new Date(t.registration_closes_at) <= now) return 'registration_closed';
  return t.hasClub ? 'assigned' : 'to_assign';
}
