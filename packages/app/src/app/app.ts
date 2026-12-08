import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { Account } from './account';
import { RankingPage } from './ranking-page';
import { dateLabel, frDate } from './season-calendar';
import { AccountService, TEAM_CATEGORIES, type PublicTournamentRow } from './account.service';
import { CreateTournament } from './create-tournament';
import { TournamentService } from './tournament.service';
import { TournamentView } from './tournament-view';

type Section = 'home' | 'tournaments' | 'create' | 'ranking' | 'account';

@Component({
  selector: 'app-root',
  imports: [Account, RankingPage, CreateTournament, TournamentView],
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
      </nav>
    </header>
    <main>
      @switch (section()) {
        @case ('home') {
          <section class="home">
            <img src="logo-5.png" alt="Rugby à 5" class="banner" />
            <h2>Rugby A 5 - LIFR</h2>
            <div class="tiles">
              @if (acc.canRunTournaments()) { <button type="button" class="primary" (click)="go('create')">Nouveau tournoi</button> }
              <button type="button" (click)="go('tournaments')">Tournois</button>
              <button type="button" (click)="go('ranking')">Classement du championnat</button>
              <button type="button" (click)="go('account')">{{ acc.signedIn() ? 'Mon compte' : 'Connexion' }}</button>
            </div>
            <h3>News</h3>
            <div class="news"><p class="muted">Aucune actualité pour l'instant.</p></div>
          </section>
        }
        @case ('tournaments') {
          @if (svc.current() && (svc.readOnly() || acc.canRunTournaments())) {
            <app-tournament-view />
          } @else {
            <section>
              @if (acc.canRunTournaments()) { <button type="button" class="primary" (click)="go('create')">Nouveau tournoi</button> }
              <h2>Tournois de la ligue</h2>
              @for (t of acc.publicTournaments(); track t.id) {
                <div class="row">
                  <button type="button" class="card" [disabled]="!t.live" (click)="openPublic(t.id)">
                    <strong>{{ publicTitle(t) }}</strong>
                    <span>{{ fr(t.date) }}{{ t.clubs ? ' · ' + t.clubs.name : '' }}{{ t.live ? '' : ' · programme à venir' }}</span>
                  </button>
                </div>
              } @empty {
                <p class="muted">Aucun tournoi publié pour l'instant.</p>
              }
              @if (acc.canRunTournaments()) {
                <h2>Tournois sur cet appareil</h2>
                @for (t of svc.list(); track t.id) {
                  <div class="row">
                    <button type="button" class="card" (click)="svc.open(t.id)">
                      <strong>{{ t.name }}</strong>
                      <span>{{ t.category ? categoryLabel(t.category) + ' · ' : '' }}{{ fr(t.date) }}</span>
                    </button>
                    <button type="button" class="link danger" (click)="remove(t.id, t.name)">Supprimer</button>
                  </div>
                } @empty {
                  <p class="muted">Aucun tournoi pour l'instant.</p>
                }
              } @else {
                <p class="muted">{{ acc.signedIn() ? "Ton compte n'a pas de rôle de gestion de tournoi (administrateur, club organisateur ou table de marque)." : 'Connecte-toi pour créer ou saisir un tournoi.' }}
                  @if (!acc.signedIn()) { <button type="button" class="link" (click)="go('account')">Connexion</button> }</p>
              }
            </section>
          }
        }
        @case ('create') {
          @if (acc.canRunTournaments()) {
            <app-create-tournament (created)="section.set('tournaments')" />
          } @else {
            <p class="muted">Réservé aux administrateurs, clubs organisateurs et tables de marque connectés.
              <button type="button" class="link" (click)="go('account')">Connexion</button></p>
          }
        }
        @case ('ranking') {
          <app-ranking-page />
        }
        @case ('account') {
          <app-account />
        }
      }
    </main>
  `,
})
export class App implements OnInit {
  protected readonly fr = frDate;
  protected readonly svc = inject(TournamentService);
  protected readonly acc = inject(AccountService);
  protected readonly section = signal<Section>('home');

  ngOnInit(): void {
    void this.svc.refresh();
    void this.acc.loadPublicTournaments();
  }

  protected publicTitle(t: PublicTournamentRow): string {
    return `${dateLabel(t.season_dates.kind, t.season_dates.round_number)} · ${t.category ? this.categoryLabel(t.category) : 'Féria'}`;
  }

  protected async openPublic(id: string): Promise<void> {
    if (!(await this.svc.openPublic(id))) alert("Le programme de ce tournoi n'est pas encore publié.");
  }

  protected categoryLabel(code: string): string {
    return TEAM_CATEGORIES[code] ?? code;
  }

  /** Change de rubrique ; quitte le tournoi ouvert pour que « Tournois » affiche la liste. */
  protected go(section: Section): void {
    this.svc.close();
    this.section.set(section);
  }

  protected remove(id: string, name: string): void {
    if (confirm(`Supprimer le tournoi « ${name} » de cet appareil ?`)) void this.svc.remove(id);
  }
}
