import { defaultFormat, existingTournament, hostedTournamentName, weekendDay } from './hosting';
import type { SheetSignature } from './signature';
import { newRosterEntries, type RosterEntry } from './roster';
import { cleanSheet, type SheetCoach, type SheetData, type SheetPlayer, type SheetReferee } from './match-sheet';
import { cacheRoles, cachedRoles, canRunTournaments, clearCachedRoles, roleLabels, type RoleRow } from './roles';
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
  season_dates: { id: string; kind: string; round_number: number; weekend_start: string }[];
}

export interface TournamentRow {
  id: string;
  season_date_id: string;
  name: string;
  category: string | null;
  date: string;
  half_day: 'morning' | 'afternoon';
  venue: string | null;
  max_teams: number;
  registration_opens_at: string | null;
  registration_closes_at: string | null;
  published: boolean;
  closed_at: string | null;
  results_validated_at: string | null;
  season_dates: { kind: string; round_number: number };
  clubs: { name: string } | null;
}

export interface HostingOffer {
  id: string;
  season_date_id: string;
  club_id: string;
  category: string | null;
  preferred_day: 'saturday' | 'sunday' | null;
  preferred_half_day: 'morning' | 'afternoon' | null;
  note: string;
  status: 'proposed' | 'accepted' | 'declined';
  proposed_by: string;
  clubs: { name: string } | null;
}

/** Représentant d'un club : peut proposer le club pour accueillir un tournoi. */
export interface ClubMember {
  user_id: string;
  club_id: string;
  profiles: { email: string; display_name: string } | null;
}

/** Tournoi publié, visible par tous ; « live » est renseigné quand son programme est publié. */
export interface PublicTournamentRow {
  id: string;
  name: string;
  category: string | null;
  date: string;
  half_day: 'morning' | 'afternoon';
  live: string | null;
  venue: string | null;
  registration_opens_at?: string | null;
  registration_closes_at?: string | null;
  closed_at?: string | null;
  season_dates: { kind: string; round_number: number };
  clubs: { name: string } | null;
}

/** Feuille de match : joueurs d'une équipe pour un tournoi. */
export interface MatchSheet {
  id: string;
  tournament_id: string;
  team_id: string;
  players: SheetPlayer[];
  referees: SheetReferee[];
  coach: SheetCoach;
  /** Signature du responsable de l'équipe. */
  signature: SheetSignature | null;
  status: 'draft' | 'submitted' | 'verified';
  verified_at: string | null;
}

export interface AccountRow {
  id: string;
  email: string;
  display_name: string;
  created_at: string;
  last_sign_in_at: string | null;
}

export interface AccountRole {
  user_id: string;
  role: 'admin' | 'organizer' | 'scorer';
  tournament_id: string | null;
}

export interface Registration {
  id: string;
  tournament_id: string;
  team_id: string;
  category: string;
  status: string;
  registered_at: string;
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
  readonly roleLabels = computed(() => roleLabels(this.roles(), this.teams().filter((t) => t.managerId && t.managerId === this.userId()).length, this.myClubs().length));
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
  readonly offers = signal<HostingOffer[]>([]);
  readonly sheets = signal<MatchSheet[]>([]);
  /** Effectif des équipes que l'on gère (ou des équipes inscrites aux tournois que l'on organise). */
  readonly roster = signal<RosterEntry[]>([]);
  /** Tournois publiés : lisibles sans compte. */
  readonly publicTournaments = signal<PublicTournamentRow[]>([]);
  /** Représentants de club : les siens, ou tous pour l'administrateur. */
  readonly members = signal<ClubMember[]>([]);
  /** Raccourci depuis l'accueil : onglet de Mon compte à ouvrir, et feuille de match à déplier. Consommé à l'ouverture. */
  readonly jump = signal<{ tab: 'inscriptions'; tournamentId?: string; teamId?: string } | null>(null);
  /** Clubs dont l'utilisateur est représentant. */
  readonly myClubs = computed(() => {
    const ids = new Set(this.members().filter((m) => m.user_id === this.userId()).map((m) => m.club_id));
    return this.clubs().filter((c) => ids.has(c.id));
  });
  /** Organisateur d'au moins un tournoi (ou administrateur) : voit les feuilles de match des équipes inscrites. */
  /** Peut préparer le programme de ce tournoi : administrateur ou club organisateur de ce tournoi. */
  canPrepare(tournamentId: string): boolean {
    return this.isAdmin() || this.roles().some((r) => r.role === 'organizer' && r.tournament_id === tournamentId);
  }

  /** Peut saisir les scores de ce tournoi : administrateur, organisateur ou table de marque du tournoi. */
  canEnter(tournamentId: string): boolean {
    return this.isAdmin() || this.roles().some((r) => (r.role === 'organizer' || r.role === 'scorer') && r.tournament_id === tournamentId);
  }

  readonly organizes = computed(() => this.isAdmin() || this.roles().some((r) => r.role === 'organizer'));
  readonly signedIn = computed(() => this.email() !== null);
  /** Peut créer et saisir des tournois : connecté, administrateur, organisateur ou table de marque. */
  readonly canRunTournaments = computed(() => canRunTournaments(this.signedIn(), this.roles()));
  private readonly storage = typeof localStorage === 'undefined' ? null : localStorage;

  constructor() {
    this.client.auth.onAuthStateChange((_event, session) => {
      this.email.set(session?.user.email ?? null);
      this.userId.set(session?.user.id ?? null);
      if (session) {
        // Sans réseau (le jour du tournoi, dans un gymnase), on garde les droits du dernier chargement.
        if (this.storage && this.roles().length === 0) {
          this.roles.set(cachedRoles(this.storage, session.user.id));
          this.isAdmin.set(this.roles().some((r) => r.role === 'admin'));
        }
        void this.refresh();
      } else {
        this.isAdmin.set(false);
        this.roles.set([]);
        this.teams.set([]);
        if (this.storage) clearCachedRoles(this.storage);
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

  /** Charge les tournois publiés (sans connexion). */
  async loadPublicTournaments(): Promise<void> {
    const { data } = await this.client
      .from('tournaments')
      .select('id, name, category, date, half_day, venue, registration_opens_at, registration_closes_at, closed_at, live:setup->>formatKey, season_dates(kind, round_number), clubs(name)')
      .eq('published', true)
      .order('date');
    this.publicTournaments.set((data ?? []) as unknown as PublicTournamentRow[]);
  }

  async refresh(): Promise<void> {
    await this.loadStandings();
    await this.loadPublicTournaments();
    const clubs = await this.client.from('clubs').select('id, code, name').order('name');
    this.clubs.set((clubs.data ?? []) as Club[]);
    const teams = await this.client.from('teams').select('id, name, category, manager_id, clubs(id, code, name)').order('name');
    this.teams.set(
      (teams.data ?? []).map((t) => ({ id: t.id as string, name: t.name as string, category: t.category as string, managerId: t.manager_id as string, club: t.clubs as unknown as Club })),
    );
    const seasons = await this.client.from('seasons').select('id, label, starts_on, ends_on, hosting_offers_close_on, season_dates(id, kind, round_number, weekend_start)').order('starts_on', { ascending: false });
    this.seasons.set((seasons.data ?? []) as Season[]);
    const tournaments = await this.client
      .from('tournaments')
      .select('id, season_date_id, name, category, date, half_day, venue, max_teams, registration_opens_at, registration_closes_at, published, closed_at, results_validated_at, season_dates(kind, round_number), clubs(name)')
      .order('date');
    this.tournaments.set((tournaments.data ?? []) as unknown as TournamentRow[]);
    const registrations = await this.client.from('registrations').select('id, tournament_id, team_id, category, status, registered_at');
    this.registrations.set((registrations.data ?? []) as Registration[]);
    const sheets = await this.client.from('match_sheets').select('id, tournament_id, team_id, players, referees, coach, signature, status, verified_at');
    this.sheets.set((sheets.data ?? []) as unknown as MatchSheet[]);
    const roster = await this.client.from('team_roster').select('id, team_id, kind, last_name, first_name, licence, minor, trained, qualification').order('last_name');
    this.roster.set((roster.data ?? []) as RosterEntry[]);
    const offers = await this.client.from('hosting_offers').select('id, season_date_id, club_id, category, preferred_day, preferred_half_day, note, status, proposed_by, clubs(name)').order('created_at');
    this.offers.set((offers.data ?? []) as unknown as HostingOffer[]);
    const members = await this.client.from('club_members').select('user_id, club_id, profiles(email, display_name)');
    this.members.set((members.data ?? []) as unknown as ClubMember[]);
    const { data, error } = await this.client.from('user_roles').select('role, tournament_id').eq('user_id', this.userId() ?? '');
    if (!error) {
      this.roles.set((data ?? []) as RoleRow[]);
      this.isAdmin.set(this.roles().some((r) => r.role === 'admin'));
      if (this.storage && this.userId()) cacheRoles(this.storage, this.userId()!, this.roles());
    }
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
    const inserted = await this.client.from('season_dates').insert(dates.map((d) => ({ ...d, season_id: id }))).select('id, kind, round_number, weekend_start');
    if (inserted.error) {
      await this.client.from('seasons').delete().eq('id', id);
      return inserted.error.message;
    }
    // Un tournoi « à attribuer » par date et catégorie (une seule pour une féria) : la grille d'attribution les montre tous.
    const made = await this.client.from('tournaments').insert(
      (inserted.data as { id: string; kind: string; round_number: number; weekend_start: string }[]).flatMap((d) =>
        (d.kind === 'feria' ? [null] : Object.keys(TEAM_CATEGORIES)).map((category) => ({
          season_date_id: d.id,
          category,
          name: hostedTournamentName(d.kind, d.round_number, category),
          date: d.weekend_start,
          half_day: 'morning',
          ...defaultFormat(d.kind),
        })),
      ),
    );
    await this.refresh();
    return made.error ? `Saison créée, mais ses tournois n'ont pas pu l'être : ${made.error.message}` : null;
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

  /** Administrateur ou organisateur : change le statut de plusieurs inscriptions (acceptée, liste d'attente, refusée). */
  async setRegistrationStatus(ids: readonly string[], status: 'registered' | 'accepted' | 'waiting' | 'declined'): Promise<string | null> {
    if (ids.length === 0) return null;
    const { error } = await this.client.from('registrations').update({ status }).in('id', [...ids]);
    if (error) return error.message;
    await this.refresh();
    return null;
  }

  /** Organisateur ou administrateur : clôture le tournoi ; les résultats attendent la validation de l'administrateur. */
  async closeTournament(id: string): Promise<string | null> {
    return this.tournamentAction('close_tournament', id);
  }

  async reopenTournament(id: string): Promise<string | null> {
    return this.tournamentAction('reopen_tournament', id);
  }

  /** Administrateur : valide les résultats d'un tournoi clôturé. */
  async validateResults(id: string): Promise<string | null> {
    return this.tournamentAction('validate_results', id);
  }

  private async tournamentAction(fn: string, id: string): Promise<string | null> {
    const { data, error } = await this.client.rpc(fn, { p_tournament: id });
    if (error) return error.message;
    await this.refresh();
    return (data as string | null) ?? null;
  }

  /** Administrateur : même période d'inscription et publication pour plusieurs tournois à la fois. */
  async updateTournaments(ids: readonly string[], fields: { registration_opens_at: string | null; registration_closes_at: string | null; published: boolean }): Promise<string | null> {
    if (ids.length === 0) return null;
    const { error } = await this.client.from('tournaments').update(fields).in('id', [...ids]);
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

  /** Représentant : propose son club pour accueillir une date. */
  async proposeOffer(offer: { club_id: string; season_date_id: string; category: string | null; preferred_day: 'saturday' | 'sunday' | null; preferred_half_day: 'morning' | 'afternoon' | null; note: string }): Promise<string | null> {
    const { error } = await this.client.from('hosting_offers').insert({ ...offer, note: offer.note.trim() });
    if (error) return error.message.includes('row-level security') ? 'Les candidatures sont closes (ou ton club ne t\'est pas rattaché).' : error.message;
    await this.refresh();
    return null;
  }

  /** Retire une candidature (le représentant tant qu'elle est ouverte, l'administrateur toujours). */
  async withdrawOffer(id: string): Promise<string | null> {
    const { error } = await this.client.from('hosting_offers').delete().eq('id', id);
    if (error) return error.message;
    await this.refresh();
    return null;
  }

  async declineOffer(id: string): Promise<string | null> {
    const { error } = await this.client.from('hosting_offers').update({ status: 'declined' }).eq('id', id);
    if (error) return error.message;
    await this.refresh();
    return null;
  }

  /**
   * Administrateur : attribue le tournoi au club candidat. Met à jour le tournoi déjà créé pour cette date et catégorie,
   * sinon en crée un ; rend le proposant organisateur ; refuse les autres candidatures pour le même tournoi.
   */
  async acceptOffer(offer: HostingOffer, day: 'saturday' | 'sunday', half: 'morning' | 'afternoon'): Promise<string | null> {
    const date = this.seasons().flatMap((s) => s.season_dates).find((d) => d.id === offer.season_date_id);
    if (!date) return 'Date du calendrier introuvable.';
    const when = weekendDay(date.weekend_start, day);
    const existing = existingTournament(this.tournaments(), offer);
    let tournamentId = existing?.id;
    if (existing) {
      const up = await this.client.from('tournaments').update({ host_club_id: offer.club_id, date: when, half_day: half }).eq('id', existing.id);
      if (up.error) return up.error.message;
    } else {
      const created = await this.client
        .from('tournaments')
        .insert({ season_date_id: offer.season_date_id, category: offer.category, name: hostedTournamentName(date.kind, date.round_number, offer.category), date: when, half_day: half, host_club_id: offer.club_id, ...defaultFormat(date.kind) })
        .select('id')
        .single();
      if (created.error) return created.error.message;
      tournamentId = (created.data as { id: string }).id;
    }
    const role = await this.client.from('user_roles').upsert({ user_id: offer.proposed_by, role: 'organizer', tournament_id: tournamentId }, { onConflict: 'user_id,role,tournament_id', ignoreDuplicates: true });
    if (role.error) return role.error.message;
    const accepted = await this.client.from('hosting_offers').update({ status: 'accepted' }).eq('id', offer.id);
    if (accepted.error) return accepted.error.message;
    const sameCategory = offer.category === null ? 'category.is.null' : `category.eq.${offer.category}`;
    const others = await this.client.from('hosting_offers').update({ status: 'declined' }).eq('season_date_id', offer.season_date_id).neq('id', offer.id).eq('status', 'proposed').or(sameCategory);
    if (others.error) return others.error.message;
    await this.refresh();
    return null;
  }

  /**
   * Administrateur : attribue un tournoi à un club sans candidature (ou en changeant de club). Crée le tournoi de cette date et catégorie
   * s'il n'existe pas, désigne les représentants du club comme organisateurs, et refuse les candidatures restantes pour ce tournoi.
   */
  async assignClub(seasonDateId: string, category: string | null, clubId: string, day: 'saturday' | 'sunday', half: 'morning' | 'afternoon'): Promise<string | null> {
    const date = this.seasons().flatMap((s) => s.season_dates).find((d) => d.id === seasonDateId);
    if (!date) return 'Date du calendrier introuvable.';
    const when = weekendDay(date.weekend_start, day);
    const existing = existingTournament(this.tournaments(), { season_date_id: seasonDateId, category });
    let tournamentId = existing?.id;
    if (existing) {
      const up = await this.client.from('tournaments').update({ host_club_id: clubId, date: when, half_day: half }).eq('id', existing.id);
      if (up.error) return up.error.message;
    } else {
      const created = await this.client
        .from('tournaments')
        .insert({ season_date_id: seasonDateId, category, name: hostedTournamentName(date.kind, date.round_number, category), date: when, half_day: half, host_club_id: clubId, ...defaultFormat(date.kind) })
        .select('id')
        .single();
      if (created.error) return created.error.message;
      tournamentId = (created.data as { id: string }).id;
    }
    const reps = this.members().filter((m) => m.club_id === clubId).map((m) => ({ user_id: m.user_id, role: 'organizer', tournament_id: tournamentId }));
    if (reps.length > 0) {
      const role = await this.client.from('user_roles').upsert(reps, { onConflict: 'user_id,role,tournament_id', ignoreDuplicates: true });
      if (role.error) return role.error.message;
    }
    const sameCategory = category === null ? 'category.is.null' : `category.eq.${category}`;
    const others = await this.client.from('hosting_offers').update({ status: 'declined' }).eq('season_date_id', seasonDateId).eq('status', 'proposed').or(sameCategory);
    if (others.error) return others.error.message;
    await this.refresh();
    return null;
  }

  /** Connexion avec le code à 6 chiffres reçu par e-mail (même e-mail que le lien) : fonctionne depuis n'importe quel appareil. */
  async verifyCode(email: string, token: string): Promise<string | null> {
    const { error } = await this.client.auth.verifyOtp({ email: email.trim(), token: token.trim(), type: 'email' });
    return error ? 'Code incorrect ou expiré. Demande un nouveau code.' : null;
  }

  /** Lieu du tournoi (administrateur ou club organisateur). Vide : effacé. */
  async setVenue(tournamentId: string, venue: string): Promise<string | null> {
    const { error } = await this.client.from('tournaments').update({ venue: venue.trim() || null }).eq('id', tournamentId);
    if (error) return error.message;
    await this.refresh();
    return null;
  }

  /** Table de marque d'un tournoi (administrateur ou club organisateur) : comptes désignés pour saisir les scores. */
  async scorers(tournamentId: string): Promise<{ role_id: string; email: string }[]> {
    const { data } = await this.client.rpc('tournament_scorers', { p_tournament: tournamentId });
    return (data ?? []) as { role_id: string; email: string }[];
  }

  /** Désigne un compte (par e-mail) comme table de marque. Rend un message d'erreur, ou null. */
  async assignScorer(tournamentId: string, email: string): Promise<string | null> {
    const { data, error } = await this.client.rpc('assign_scorer', { p_tournament: tournamentId, p_email: email });
    return error ? error.message : ((data as string | null) ?? null);
  }

  async removeScorer(roleId: string): Promise<string | null> {
    const { error } = await this.client.rpc('remove_scorer', { p_role: roleId });
    return error ? error.message : null;
  }

  /** Administrateur : tous les comptes (avec dernière connexion) et tous les rôles. */
  async loadAccounts(): Promise<{ accounts: AccountRow[]; roles: AccountRole[]; error: string | null }> {
    const accounts = await this.client.rpc('admin_accounts');
    const roles = await this.client.from('user_roles').select('user_id, role, tournament_id');
    return { accounts: (accounts.data ?? []) as AccountRow[], roles: (roles.data ?? []) as AccountRole[], error: accounts.error?.message ?? roles.error?.message ?? null };
  }

  async setAdmin(userId: string, admin: boolean): Promise<string | null> {
    const { data, error } = await this.client.rpc('set_admin', { p_user: userId, p_admin: admin });
    if (error) return error.message;
    await this.refresh();
    return (data as string | null) ?? null;
  }

  async deleteAccount(userId: string): Promise<string | null> {
    const { data, error } = await this.client.rpc('delete_account', { p_user: userId });
    if (error) return error.message;
    await this.refresh();
    return (data as string | null) ?? null;
  }

  async renameAccount(userId: string, displayName: string): Promise<string | null> {
    const { error } = await this.client.from('profiles').update({ display_name: displayName.trim() }).eq('id', userId);
    return error ? error.message : null;
  }

  /** Retire un rôle d'organisateur ou de table de marque. */
  async removeTournamentRole(userId: string, role: 'organizer' | 'scorer', tournamentId: string): Promise<string | null> {
    const { error } = await this.client.from('user_roles').delete().eq('user_id', userId).eq('role', role).eq('tournament_id', tournamentId);
    if (error) return error.message;
    await this.refresh();
    return null;
  }

  /** Administrateur : rattache un compte (par e-mail) à un club comme représentant. */
  async addClubMember(email: string, clubId: string): Promise<string | null> {
    const found = await this.client.from('profiles').select('id').ilike('email', email.trim()).limit(1);
    if (found.error) return found.error.message;
    const id = (found.data ?? [])[0]?.id as string | undefined;
    if (!id) return "Aucun compte avec cet e-mail : la personne doit d'abord se connecter une fois à l'appli.";
    const { error } = await this.client.from('club_members').insert({ user_id: id, club_id: clubId });
    if (error) return error.code === '23505' ? 'Cette personne représente déjà ce club.' : error.message;
    await this.refresh();
    return null;
  }

  async removeClubMember(userId: string, clubId: string): Promise<string | null> {
    const { error } = await this.client.from('club_members').delete().eq('user_id', userId).eq('club_id', clubId);
    if (error) return error.message;
    await this.refresh();
    return null;
  }

  /** Administrateur : fixe la date limite des candidatures d'une saison. */
  async setOffersDeadline(seasonId: string, date: string): Promise<string | null> {
    const { error } = await this.client.from('seasons').update({ hosting_offers_close_on: date || null }).eq('id', seasonId);
    if (error) return error.message;
    await this.refresh();
    return null;
  }

  /** Enregistre la feuille de match d'une équipe pour un tournoi (une seule par équipe et par tournoi). */
  async saveSheet(tournamentId: string, teamId: string, data: SheetData, status: MatchSheet['status'], signature?: SheetSignature): Promise<string | null> {
    const { error } = await this.client
      .from('match_sheets')
      .upsert({ tournament_id: tournamentId, team_id: teamId, ...cleanSheet(data), status, ...(signature ? { signature } : {}) }, { onConflict: 'tournament_id,team_id' });
    if (error) return error.message.includes('row-level security') ? "Cette feuille n'est plus modifiable (déjà vérifiée) ou l'équipe n'est pas inscrite." : error.message;
    await this.refresh();
    return null;
  }

  /** Responsable : garde dans l'effectif les personnes de la feuille que l'équipe ne connaît pas encore. */
  async saveToRoster(teamId: string, data: SheetData): Promise<string | null> {
    const news = newRosterEntries(this.roster().filter((e) => e.team_id === teamId), data);
    if (news.length === 0) return null;
    const { error } = await this.client.from('team_roster').insert(news.map((e) => ({ ...e, team_id: teamId })));
    if (error) return error.message;
    await this.refresh();
    return null;
  }

  /** Responsable : retire une personne de l'effectif (les feuilles déjà remplies ne changent pas). */
  async removeFromRoster(id: string): Promise<string | null> {
    const { error } = await this.client.from('team_roster').delete().eq('id', id);
    if (error) return error.message;
    await this.refresh();
    return null;
  }

  /** Organisateur : vérifie la feuille, ou la rouvre. */
  async setSheetStatus(id: string, status: MatchSheet['status']): Promise<string | null> {
    const { error } = await this.client.from('match_sheets').update({ status }).eq('id', id);
    if (error) return error.message;
    await this.refresh();
    return null;
  }
}
