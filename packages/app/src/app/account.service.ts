import { roleLabels, type RoleRow } from './roles';
import { computed, inject, Injectable, InjectionToken, signal } from '@angular/core';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { SeasonDateRow } from './season-calendar';
import { regionalStandings, type RegionalBase } from '@rugby-a5/tournament';
import type { RegionalOutcome } from './regional-results';
import { SUPABASE_KEY, SUPABASE_URL } from './supabase.config';

/** Catégories d'équipe (le +50 mixte n'existe pas encore dans le moteur de règles). */
export const TEAM_CATEGORIES: Record<string, string> = {
  OPEN_M: 'Open masculin',
  OPEN_F: 'Open féminin',
  P35: 'Masculin +35',
  MIXTE: 'Mixte',
  M35: 'Mixte +35',
  M50: 'Mixte +50',
};

export interface Club {
  id: string;
  code: string;
  name: string;
}

export interface Season {
  id: string;
  label: string;
  starts_on: string;
  ends_on: string;
  hosting_offers_close_on: string | null;
  season_dates: { kind: string; round_number: number; weekend_start: string }[];
}

export interface TournamentRow {
  id: string;
  name: string;
  category: string | null;
  date: string;
  half_day: 'morning' | 'afternoon';
  max_teams: number;
  registration_opens_at: string | null;
  registration_closes_at: string | null;
  published: boolean;
  season_dates: { kind: string; round_number: number };
  clubs: { name: string } | null;
}

export interface Registration {
  id: string;
  tournament_id: string;
  team_id: string;
  category: string;
  status: string;
}

/** Les inscriptions sont ouvertes entre les deux horaires du tournoi (une clôture est obligatoire). */
export function registrationOpen(t: Pick<TournamentRow, 'registration_opens_at' | 'registration_closes_at'>, now = new Date()): boolean {
  if (!t.registration_closes_at) return false;
  if (t.registration_opens_at && new Date(t.registration_opens_at) > now) return false;
  return new Date(t.registration_closes_at) > now;
}

export interface Standing {
  season_id: string;
  season_label: string;
  season_starts_on: string;
  category: string;
  team_id: string;
  team_name: string;
  club_name: string;
  club_code: string;
  rank: number;
  points: number;
  tries_diff: number;
  tries: number;
  participations: number;
  through_round: number;
}

export interface Team {
  id: string;
  managerId?: string;
  name: string;
  category: string;
  club: Club;
}

export const SUPABASE_CLIENT = new InjectionToken<SupabaseClient>('supabase-client', {
  providedIn: 'root',
  factory: () => createClient(SUPABASE_URL, SUPABASE_KEY),
});

/** Compte de l'utilisateur : connexion par lien magique, équipes et clubs. L'application reste utilisable sans connexion ni réseau. */
@Injectable({ providedIn: 'root' })
export class AccountService {
  private readonly client = inject(SUPABASE_CLIENT);

  readonly email = signal<string | null>(null);
  readonly isAdmin = signal(false);
  readonly userId = signal<string | null>(null);
  /** Rôles de l'utilisateur connecté (admin, organisateur et table de marque par tournoi). */
  readonly roles = signal<RoleRow[]>([]);
  /** Libellés des rôles, y compris responsable d'équipe. */
  readonly roleLabels = computed(() => roleLabels(this.roles(), this.teams().filter((t) => t.managerId && t.managerId === this.userId()).length));
  readonly teams = signal<Team[]>([]);
  readonly clubs = signal<Club[]>([]);
  readonly seasons = signal<Season[]>([]);
  readonly tournaments = signal<TournamentRow[]>([]);
  /** Classement du championnat (toutes catégories), lisible sans compte. */
  readonly standings = signal<Standing[]>([]);
  /** Rang régional de la saison en cours, par équipe. */
  readonly rankings = computed(() => {
    const latest = this.standings().reduce((max, r) => (r.season_starts_on > max ? r.season_starts_on : max), '');
    return this.standings().filter((r) => r.season_starts_on === latest).map((r) => ({ team_id: r.team_id, category: r.category, rank: r.rank }));
  });
  readonly registrations = signal<Registration[]>([]);
  readonly signedIn = computed(() => this.email() !== null);

  constructor() {
    this.client.auth.onAuthStateChange((_event, session) => {
      this.email.set(session?.user.email ?? null);
      this.userId.set(session?.user.id ?? null);
      if (session) void this.refresh();
      else {
        this.isAdmin.set(false);
        this.roles.set([]);
        this.teams.set([]);
      }
    });
  }

  /** Envoie le lien de connexion par e-mail. Renvoie un message d'erreur, ou null si tout va bien. */
  async sendMagicLink(email: string, redirectTo: string): Promise<string | null> {
    const { error } = await this.client.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: redirectTo } });
    return error ? error.message : null;
  }

  async signOut(): Promise<void> {
    await this.client.auth.signOut();
  }

  /** Charge le classement du championnat : public, sans connexion. */
  async loadStandings(): Promise<void> {
    const { data } = await this.client.from('regional_standings').select('*').order('rank');
    this.standings.set((data ?? []) as Standing[]);
  }

  async refresh(): Promise<void> {
    await this.loadStandings();
    const clubs = await this.client.from('clubs').select('id, code, name').order('name');
    this.clubs.set((clubs.data ?? []) as Club[]);
    const teams = await this.client.from('teams').select('id, name, category, manager_id, clubs(id, code, name)').order('name');
    this.teams.set(
      (teams.data ?? []).map((t) => ({ id: t.id as string, name: t.name as string, category: t.category as string, managerId: t.manager_id as string, club: t.clubs as unknown as Club })),
    );
    const seasons = await this.client.from('seasons').select('id, label, starts_on, ends_on, hosting_offers_close_on, season_dates(kind, round_number, weekend_start)').order('starts_on', { ascending: false });
    this.seasons.set((seasons.data ?? []) as Season[]);
    const tournaments = await this.client
      .from('tournaments')
      .select('id, name, category, date, half_day, max_teams, registration_opens_at, registration_closes_at, published, season_dates(kind, round_number), clubs(name)')
      .order('date');
    this.tournaments.set((tournaments.data ?? []) as unknown as TournamentRow[]);
    const registrations = await this.client.from('registrations').select('id, tournament_id, team_id, category, status');
    this.registrations.set((registrations.data ?? []) as Registration[]);
    const { data } = await this.client.from('user_roles').select('role, tournament_id').eq('user_id', this.userId() ?? '');
    this.roles.set((data ?? []) as RoleRow[]);
    this.isAdmin.set(this.roles().some((r) => r.role === 'admin'));
  }

  /** Crée une équipe pour le club dont on donne le code. Renvoie un message d'erreur, ou null. */
  async addTeam(clubCode: string, name: string, category: string): Promise<string | null> {
    const club = this.clubs().find((c) => c.code.toLowerCase() === clubCode.trim().toLowerCase());
    if (!club) return "Code club inconnu : demande à l'administrateur de la ligue de créer ton club.";
    const { error } = await this.client.from('teams').insert({ club_id: club.id, name: name.trim(), category });
    if (error) return error.code === '23505' ? 'Ce club a déjà une équipe de ce nom dans cette catégorie.' : error.message;
    await this.refresh();
    return null;
  }

  /** Administrateur : crée un club. */
  async addClub(code: string, name: string): Promise<string | null> {
    const { error } = await this.client.from('clubs').insert({ code: code.trim(), name: name.trim() });
    if (error) return error.code === '23505' ? 'Ce code club existe déjà.' : error.message;
    await this.refresh();
    return null;
  }

  /** Administrateur : crée une saison et son calendrier. Renvoie un message d'erreur, ou null. */
  async createSeason(season: { label: string; starts_on: string; ends_on: string; hosting_offers_close_on: string }, dates: SeasonDateRow[]): Promise<string | null> {
    const created = await this.client
      .from('seasons')
      .insert({ ...season, hosting_offers_close_on: season.hosting_offers_close_on || null })
      .select('id')
      .single();
    if (created.error) return created.error.code === '23505' ? 'Cette saison existe déjà.' : created.error.message;
    const id = (created.data as { id: string }).id;
    const inserted = await this.client.from('season_dates').insert(dates.map((d) => ({ ...d, season_id: id })));
    if (inserted.error) {
      await this.client.from('seasons').delete().eq('id', id);
      return inserted.error.message;
    }
    await this.refresh();
    return null;
  }

  /** Administrateur : modifie le code et le nom d'un club. */
  async updateClub(id: string, code: string, name: string): Promise<string | null> {
    const { error } = await this.client.from('clubs').update({ code: code.trim(), name: name.trim() }).eq('id', id);
    if (error) return error.code === '23505' ? 'Ce code club existe déjà.' : error.message;
    await this.refresh();
    return null;
  }

  /** Administrateur : supprime un club qui n'a ni équipe ni tournoi. */
  async deleteClub(id: string): Promise<string | null> {
    const { error } = await this.client.from('clubs').delete().eq('id', id);
    if (error) return error.code === '23503' ? "Suppression impossible : ce club a des équipes ou accueille des tournois. Modifie-le, ou rattache d'abord ses équipes et ses tournois à un autre club." : error.message;
    await this.refresh();
    return null;
  }

  /** Modifie une équipe (le changement de club est réservé à l'administrateur par la base). */
  async updateTeam(id: string, fields: { name: string; category: string; club_id?: string }): Promise<string | null> {
    const { error } = await this.client.from('teams').update({ ...fields, name: fields.name.trim() }).eq('id', id);
    if (error) return error.code === '23505' ? 'Ce club a déjà une équipe de ce nom dans cette catégorie.' : error.message;
    await this.refresh();
    return null;
  }

  /** Administrateur : supprime une équipe (et ses inscriptions). */
  async deleteTeam(id: string): Promise<string | null> {
    const { error } = await this.client.from('teams').delete().eq('id', id);
    if (error) return error.message;
    await this.refresh();
    return null;
  }

  /** Inscrit une équipe à un tournoi. */
  async register(tournamentId: string, teamId: string): Promise<string | null> {
    const { error } = await this.client.from('registrations').insert({ tournament_id: tournamentId, team_id: teamId });
    if (error) {
      if (error.code === '23505') return 'Cette équipe est déjà inscrite à ce tournoi.';
      if (error.code === '42501') return "Les inscriptions ne sont pas ouvertes pour ce tournoi, ou cette équipe n'est pas la tienne.";
      return error.message;
    }
    await this.refresh();
    return null;
  }

  /** Annule une inscription (tant que les inscriptions sont ouvertes, ou par l'administrateur). */
  async cancelRegistration(id: string): Promise<string | null> {
    const { error } = await this.client.from('registrations').delete().eq('id', id);
    if (error) return error.message;
    await this.refresh();
    return null;
  }

  /** Administrateur : période d'inscription et publication d'un tournoi. */
  async updateTournament(id: string, fields: { registration_opens_at: string | null; registration_closes_at: string | null; published: boolean }): Promise<string | null> {
    const { error } = await this.client.from('tournaments').update(fields).eq('id', id);
    if (error) return error.message;
    await this.refresh();
    return null;
  }

  /**
   * Administrateur : enregistre les résultats d'un open (remplace ceux déjà envoyés pour la même date) puis recalcule le
   * classement régional de la catégorie : totaux de départ de la ligue + opens suivants, classés par points puis différence d'essais.
   */
  async publishOpenResult(outcome: RegionalOutcome): Promise<string | null> {
    const season = this.seasons().find((s) => s.label === outcome.season);
    if (!season) return "Saison introuvable : ouvre le tournoi connecté pour qu'elle soit chargée.";
    if (outcome.rows.length === 0) return 'Aucune équipe de la base dans ce tournoi.';
    const key = { season_id: season.id, category: outcome.category };

    const del = await this.client.from('open_results').delete().eq('season_id', key.season_id).eq('category', key.category).eq('round_number', outcome.round);
    if (del.error) return del.error.message;
    const ins = await this.client.from('open_results').insert(
      outcome.rows.map((r) => ({ ...key, round_number: outcome.round, team_id: r.teamId, place: r.place, tries_diff: r.triesDiff, tries: r.tries })),
    );
    if (ins.error) return ins.error.message;

    const base = await this.client.from('regional_base').select('team_id, points, tries_diff, tries, participations, through_round').eq('season_id', key.season_id).eq('category', key.category);
    if (base.error) return base.error.message;
    const results = await this.client.from('open_results').select('round_number, team_id, place, tries_diff, tries').eq('season_id', key.season_id).eq('category', key.category);
    if (results.error) return results.error.message;

    const baseRows = (base.data ?? []) as { team_id: string; points: number; tries_diff: number; tries: number; participations: number; through_round: number }[];
    const baseRound = Math.max(0, ...baseRows.map((b) => b.through_round));
    const later = ((results.data ?? []) as { round_number: number; team_id: string; place: number; tries_diff: number; tries: number }[]).filter((r) => r.round_number > baseRound);
    const rounds = [...new Set(later.map((r) => r.round_number))].sort((a, b) => a - b);
    const standings = regionalStandings(
      rounds.map((n) => later.filter((r) => r.round_number === n).map((r) => ({ teamId: r.team_id, place: r.place, triesDiff: r.tries_diff, tries: r.tries }))),
      baseRows.map((b): RegionalBase => ({ teamId: b.team_id, points: Number(b.points), triesDiff: b.tries_diff, tries: b.tries, participations: b.participations })),
    );
    const through = Math.max(baseRound, ...rounds);
    const up = await this.client.from('regional_rankings').upsert(
      standings.map((s) => ({ ...key, team_id: s.teamId, rank: s.rank, points: s.points, tries_diff: s.triesDiff, tries: s.tries, participations: s.tournaments, through_round: through })),
      { onConflict: 'season_id,category,team_id' },
    );
    if (up.error) return up.error.message;
    await this.refresh();
    return null;
  }
}
