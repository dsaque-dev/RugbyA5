import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { Account } from './account';
import { ConfirmDialog, ConfirmService } from './confirm';
import { LiveScores } from './live-scores';
import { FORMATS } from './formats';
import { sheetsToFill, upcomingTournaments } from './home';
import { RankingPage } from './ranking-page';
import { dateLabel, frDate } from './season-calendar';
import { tournamentTitle } from './tournament-label';
import { AccountService, registrationOpen, TEAM_CATEGORIES, type PublicTournamentRow, type TournamentRow } from './account.service';
import { CreateTournament } from './create-tournament';
import { TournamentService } from './tournament.service';
import { TournamentFile } from './tournament-file';
import { tournamentPhase, PHASE_LABEL } from './tournament-phase';
import { TournamentView } from './tournament-view';

type Section = 'home' | 'tournaments' | 'create' | 'ranking' | 'account' | 'admin';

@Component({
  selector: 'app-root',
  imports: [Account, ConfirmDialog, LiveScores, RankingPage, CreateTournament, TournamentFile, TournamentView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header>
      <button type="button" class="brand" (click)="go('home')">
        <img src="logo-5.png" alt="" class="logo" />
        <span>Rugby à 5</span>
      </button>
      <nav>
        <button type="button" [class.active]="section() === 'home'" (click)="go('home')">Accueil</button>
        <button type="button" [class.active]="section() === 'tournaments'" (click)="go('tournaments')">Tournois</button>
        <button type="button" [class.active]="section() === 'ranking'" (click)="go('ranking')">Classement</button>
        <button type="button" [class.active]="section() === 'account'" (click)="go('account')">{{ acc.signedIn() ? 'Mon compte' : 'Connexion' }}</button>
        @if (acc.isAdmin()) { <button type="button" [class.active]="section() === 'admin'" (click)="go('admin')">Administration</button> }
      </nav>
    </header>
    <main>
      @switch (section()) {
        @case ('home') {
          <section class="home">
            <img src="logo-5.png" alt="Rugby à 5" class="hero" />
            <h2>Rugby A 5 - LIFR</h2>
            <div class="tiles">
              @if (acc.canRunTournaments()) { <button type="button" class="primary" (click)="go('create')">Nouveau tournoi</button> }
              <button type="button" (click)="go('tournaments')">Tournois</button>
              <button type="button" (click)="go('ranking')">Classement du championnat</button>
              <button type="button" (click)="go('account')">{{ acc.signedIn() ? 'Mon compte' : 'Connexion' }}</button>
            </div>
            @if (todo().length > 0) {
              <div class="todo">
                <h3>À faire</h3>
                @for (s of todo(); track s.teamId + s.tournamentId) {
                  <button type="button" class="card" (click)="jumpTo(s.tournamentId, s.teamId)">
                    <strong>La feuille de match de {{ s.teamName }} est à remplir</strong>
                    <span>Tournoi du {{ fr(s.date) }}</span>
                  </button>
                }
              </div>
            }
            @if (acc.isAdmin() && toValidate().length > 0) {
              <div class="todo">
                <h3>Résultats à valider</h3>
                @for (t of toValidate(); track t.id) {
                  <button type="button" class="card" (click)="openToValidate(t.id)">
                    <strong>{{ titleOf(t) }}</strong>
                    <span>{{ fr(t.date) }} · clôturé par l'organisateur : vérifier et envoyer au classement</span>
                  </button>
                }
              </div>
            }
            @if (openRegistrations() > 0 && acc.signedIn() && acc.teams().length > 0) {
              <div class="todo">
                <h3>Inscriptions ouvertes</h3>
                <button type="button" class="card" (click)="jumpTo()">
                  <strong>{{ openRegistrations() }} tournoi{{ openRegistrations() > 1 ? 's' : '' }} ouvert{{ openRegistrations() > 1 ? 's' : '' }} aux inscriptions</strong>
                  <span>Inscrire mes équipes</span>
                </button>
              </div>
            }
            @if (liveToday().length > 0) {
              <h3>En direct</h3>
              <app-live-scores [tournaments]="liveToday()" (open)="openPublic($event)" />
            }
            <h3>Cette semaine</h3>
            @for (t of thisWeek(); track t.id) {
              <button type="button" class="card" [disabled]="!t.live" (click)="openPublic(t.id)">
                <strong>{{ publicTitle(t) }}</strong>
                <span>{{ fr(t.date) }}, {{ t.half_day === 'morning' ? 'matin' : 'après-midi' }}{{ t.clubs ? ' · ' + t.clubs.name : '' }}{{ t.venue ? ' · ' + t.venue : '' }}{{ t.live ? ' · suivre les scores' : ' · programme à venir' }}</span>
              </button>
            }
            @for (t of localWeek(); track t.id) {
              <button type="button" class="card" (click)="svc.open(t.id)">
                <strong>{{ t.name }}</strong>
                <span>{{ fr(t.date) }} · programme sur cet appareil</span>
              </button>
            }
            @if (thisWeek().length === 0 && localWeek().length === 0) {
              <p class="muted">Aucun tournoi prévu dans les 7 prochains jours.</p>
            }
          </section>
        }
        @case ('tournaments') {
          @if (svc.current() && (svc.readOnly() || acc.canRunTournaments())) {
            <app-tournament-view />
          } @else {
            @if (fileId(); as id) {
              <app-tournament-file [tournamentId]="id" (back)="fileId.set(null)" (prepare)="fileId.set(null); prepare($event)" (enter)="svc.openForEntry($event)" />
            } @else {
            <section>
              @if (acc.canRunTournaments()) { <button type="button" class="primary" (click)="go('create')">Nouveau tournoi</button> }
              @if (myTournaments().length > 0) {
                <h2>Mes tournois à organiser</h2>
                @for (t of myTournaments(); track t.id) {
                  <div class="row">
                    <button type="button" class="card" (click)="fileId.set(t.id)">
                      <strong>{{ titleOf(t) }}</strong>
                      <span>{{ fr(t.date) }}, {{ t.half_day === 'morning' ? 'matin' : 'après-midi' }}{{ t.clubs ? ' · ' + t.clubs.name : '' }}{{ t.venue ? ' · ' + t.venue : '' }}</span>
                      <span class="state">{{ phaseOfRow(t) }} · ouvrir la fiche d'organisation</span>
                    </button>
                  </div>
                }
              }
              <h2>Tournois de la ligue</h2>
              <div class="filters">
                <button type="button" [class.active]="!catFilter()" (click)="catFilter.set('')">Toutes</button>
                @for (c of leagueCategories(); track c.code) {
                  <button type="button" [class.active]="catFilter() === c.code" (click)="catFilter.set(c.code)">{{ c.label }}</button>
                }
              </div>
              @for (r of leagueRows(); track r.t.id) {
                <div class="row">
                  <button type="button" class="card" [disabled]="!r.local && !r.t.live" (click)="r.local ? svc.open(r.local.id) : openPublic(r.t.id)">
                    <strong>{{ publicTitle(r.t) }}</strong>
                    <span>{{ fr(r.t.date) }}, {{ r.t.half_day === 'morning' ? 'matin' : 'après-midi' }}{{ r.t.clubs ? ' · ' + r.t.clubs.name : ' · club à désigner' }}{{ r.t.venue ? ' · ' + r.t.venue : '' }}{{ r.teams ? ' · ' + r.teams + ' équipes' : '' }}</span>
                    <span class="state">{{ phaseOf(r.t) }}{{ r.local ? ' · programme sur cet appareil' : '' }}</span>
                  </button>
                  @if (acc.canPrepare(r.t.id)) { <button type="button" class="link" (click)="fileId.set(r.t.id)">Fiche du tournoi</button> }
                  @if (!r.t.live && !r.local && acc.canPrepare(r.t.id)) {
                    <button type="button" class="primary" (click)="prepare(r.t.id)">Préparer le programme</button>
                  }
                  @if (!r.local && r.t.live && acc.canEnter(r.t.id)) { <button type="button" class="link" (click)="svc.openForEntry(r.t.id)">Ouvrir pour saisir les scores</button> }
                  @if (r.local) { <button type="button" class="link danger" (click)="remove(r.local.id, r.local.name)">Retirer de cet appareil</button> }
                </div>
              } @empty {
                <p class="muted">Aucun tournoi pour cette sélection.</p>
              }
              @if (acc.canRunTournaments() && offCalendar().length > 0) {
                <h2>Autres tournois sur cet appareil</h2>
                @for (t of offCalendar(); track t.id) {
                  <div class="row">
                    <button type="button" class="card" (click)="svc.open(t.id)">
                      <strong>{{ t.name }}</strong>
                      <span>{{ t.category ? categoryLabel(t.category) + ' · ' : '' }}{{ fr(t.date) }}</span>
                    </button>
                    <button type="button" class="link danger" (click)="remove(t.id, t.name)">Supprimer</button>
                  </div>
                }
              }
              @if (!acc.canRunTournaments()) {
                <p class="muted">{{ acc.signedIn() ? "Ton compte n'a pas de rôle de gestion de tournoi (administrateur, club organisateur ou table de marque)." : 'Connecte-toi pour créer ou saisir un tournoi.' }}
                  @if (!acc.signedIn()) { <button type="button" class="link" (click)="go('account')">Connexion</button> }</p>
              }
            </section>
            }
          }
        }
        @case ('create') {
          @if (acc.canRunTournaments()) {
            <app-create-tournament [forTournament]="prepareId()" (created)="section.set('tournaments')" />
          } @else {
            <p class="muted">Réservé aux administrateurs, clubs organisateurs et tables de marque connectés.
              <button type="button" class="link" (click)="go('account')">Connexion</button></p>
          }
        }
        @case ('ranking') {
          <app-ranking-page />
        }
        @case ('account') {
          <app-account scope="account" />
        }
        @case ('admin') {
          <app-account scope="admin" />
        }
      }
    </main>
    <app-confirm-dialog />
  `,
})
export class App implements OnInit {
  protected readonly fr = frDate;
  protected readonly svc = inject(TournamentService);
  protected readonly acc = inject(AccountService);
  private readonly dialog = inject(ConfirmService);
  protected readonly section = signal<Section>('home');
  protected readonly catFilter = signal('');
  private readonly today = () => new Date().toISOString().slice(0, 10);
  /** Tournois du jour dont le programme est publié. */
  protected readonly liveToday = computed(() => this.acc.publicTournaments().filter((t) => t.date === this.today() && t.live));
  protected readonly thisWeek = computed(() => upcomingTournaments(this.acc.publicTournaments(), this.today()));
  protected readonly todo = computed(() =>
    sheetsToFill({ userId: this.acc.userId(), teams: this.acc.teams(), registrations: this.acc.registrations(), sheets: this.acc.sheets(), tournaments: this.acc.tournaments(), today: this.today() }),
  );
  /** Tournois clôturés par leur organisateur, dont les résultats attendent la validation de l'administrateur. */
  protected readonly toValidate = computed(() => this.acc.tournaments().filter((t) => t.closed_at && !t.results_validated_at));
  protected readonly openRegistrations = computed(() => this.acc.tournaments().filter((t) => registrationOpen(t) && t.date >= this.today()).length);
  /** Tournoi attribué dont on prépare le programme (null : nouveau tournoi libre). */
  protected readonly prepareId = signal<string | null>(null);
  /** Fiche de tournoi ouverte (organisateur ou administrateur). */
  protected readonly fileId = signal<string | null>(null);

  /** Tournois du calendrier, avec la copie présente sur cet appareil et le nombre d'équipes du format. */
  protected readonly leagueRows = computed(() => {
    const local = this.svc.list();
    return this.acc
      .publicTournaments()
      .filter((t) => !this.catFilter() || t.category === this.catFilter())
      .map((t) => ({ t, local: local.find((l) => l.dbTournamentId === t.id), teams: FORMATS.find((f) => f.key === t.live)?.teams ?? 0 }));
  });
  protected readonly leagueCategories = computed(() => {
    const codes = new Set(this.acc.publicTournaments().map((t) => t.category).filter((c): c is string => !!c));
    return [...codes].map((code) => ({ code, label: TEAM_CATEGORIES[code] ?? code }));
  });
  /** Tournois de l'appareil qui ne correspondent à aucun tournoi du calendrier. */
  protected readonly offCalendar = computed(() => {
    const published = new Set(this.acc.publicTournaments().map((t) => t.id));
    return this.svc.list().filter((l) => !l.dbTournamentId || !published.has(l.dbTournamentId));
  });
  /** Tournois de l'appareil de la semaine que la liste publique ne montre pas (programme pas encore publié). */
  protected readonly localWeek = computed(() => upcomingTournaments(this.offCalendar(), this.today()));

  ngOnInit(): void {
    void this.svc.refresh().then(() => this.svc.syncBackground());
    void this.acc.loadPublicTournaments();
  }

  /** Tournois dont l'utilisateur est l'organisateur désigné (même non publiés) : accès à leur fiche, sans passer par la liste publique. */
  protected readonly myTournaments = computed(() =>
    this.acc
      .tournaments()
      .filter((t) => this.acc.roles().some((r) => r.role === 'organizer' && r.tournament_id === t.id) && !t.results_validated_at)
      .sort((a, b) => a.date.localeCompare(b.date)),
  );

  protected phaseOfRow(t: TournamentRow): string {
    const kept = this.acc.registrations().filter((r) => r.tournament_id === t.id && r.status === 'accepted').length;
    const live = !!this.acc.publicTournaments().find((p) => p.id === t.id)?.live;
    return PHASE_LABEL[tournamentPhase({ hasClub: !!t.clubs, registration_opens_at: t.registration_opens_at, registration_closes_at: t.registration_closes_at, keptTeams: kept, hasProgram: live, date: t.date, closedAt: t.closed_at }, this.today())];
  }

  /** État unique du tournoi : libellé affiché sur la carte. */
  protected phaseOf(t: PublicTournamentRow): string {
    const kept = this.acc.registrations().filter((r) => r.tournament_id === t.id && r.status === 'accepted').length;
    return PHASE_LABEL[tournamentPhase(
      { hasClub: !!t.clubs, registration_opens_at: t.registration_opens_at ?? null, registration_closes_at: t.registration_closes_at ?? null, keptTeams: kept, hasProgram: !!t.live, date: t.date, closedAt: t.closed_at ?? null },
      this.today(),
    )];
  }

  protected publicTitle(t: PublicTournamentRow): string {
    return `${dateLabel(t.season_dates.kind, t.season_dates.round_number)} · ${t.category ? this.categoryLabel(t.category) : 'Féria'}`;
  }

  protected titleOf(t: TournamentRow): string {
    return tournamentTitle(t);
  }

  protected async openPublic(id: string): Promise<void> {
    if (!(await this.svc.openPublic(id))) await this.dialog.info("Le programme de ce tournoi n'est pas encore publié.");
  }

  protected categoryLabel(code: string): string {
    return TEAM_CATEGORIES[code] ?? code;
  }

  /** Change de rubrique ; quitte le tournoi ouvert pour que « Tournois » affiche la liste. */
  protected go(section: Section): void {
    this.svc.close();
    this.prepareId.set(null);
    this.fileId.set(null);
    this.section.set(section);
  }

  /** Ouvre Mon compte directement sur Inscriptions, avec la feuille de match demandée dépliée. */
  protected jumpTo(tournamentId?: string, teamId?: string): void {
    this.acc.jump.set({ tab: 'inscriptions', tournamentId, teamId });
    this.go('account');
  }

  /** Accueil de l'administrateur : charge le tournoi clôturé puis passe à l'écran Tournois pour le vérifier et l'envoyer. */
  protected async openToValidate(tournamentId: string): Promise<void> {
    this.fileId.set(null);
    await this.svc.openForEntry(tournamentId);
    this.section.set('tournaments');
  }

  protected prepare(tournamentId: string): void {
    this.go('create');
    this.prepareId.set(tournamentId);
  }

  protected remove(id: string, name: string): void {
    void this.dialog.ask(`Supprimer le tournoi « ${name} » de cet appareil ?`, 'Supprimer', true).then(async (ok) => {
      if (ok) await this.svc.remove(id);
    });
  }
}
