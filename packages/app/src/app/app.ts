import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { Account } from './account';
import { RankingPage } from './ranking-page';
import { AccountService, TEAM_CATEGORIES } from './account.service';
import { CreateTournament } from './create-tournament';
import { TournamentService } from './tournament.service';
import { TournamentView } from './tournament-view';

@Component({
  selector: 'app-root',
  imports: [Account, RankingPage, CreateTournament, TournamentView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header>
      <h1>Rugby à 5 · Tournoi</h1>
      @if (svc.current() || creating() || account() || ranking()) {
        <button type="button" class="link" (click)="home()">← Tournois</button>
      } @else {
        <button type="button" class="link" (click)="ranking.set(true)">Classement</button>
        <button type="button" class="link" (click)="account.set(true)">{{ acc.signedIn() ? 'Mon compte' : 'Connexion' }}</button>
      }
    </header>
    <main>
      @if (svc.current()) {
        <app-tournament-view />
      } @else if (ranking()) {
        <app-ranking-page />
      } @else if (account()) {
        <app-account />
      } @else if (creating()) {
        <app-create-tournament (created)="creating.set(false)" />
      } @else {
        <section>
          <button type="button" class="primary" (click)="creating.set(true)">Nouveau tournoi</button>
          <h2>Tournois sur cet appareil</h2>
          @for (t of svc.list(); track t.id) {
            <div class="row">
              <button type="button" class="card" (click)="svc.open(t.id)">
                <strong>{{ t.name }}</strong>
                <span>{{ t.category ? categoryLabel(t.category) + ' · ' : '' }}{{ t.date }}</span>
              </button>
              <button type="button" class="link danger" (click)="remove(t.id, t.name)">Supprimer</button>
            </div>
          } @empty {
            <p class="muted">Aucun tournoi pour l'instant.</p>
          }
        </section>
      }
    </main>
  `,
})
export class App implements OnInit {
  protected readonly svc = inject(TournamentService);
  protected readonly acc = inject(AccountService);
  protected readonly creating = signal(false);
  protected readonly account = signal(false);
  protected readonly ranking = signal(false);

  ngOnInit(): void {
    void this.svc.refresh();
  }

  protected categoryLabel(code: string): string {
    return TEAM_CATEGORIES[code] ?? code;
  }

  protected home(): void {
    this.creating.set(false);
    this.account.set(false);
    this.ranking.set(false);
    this.svc.close();
  }

  protected remove(id: string, name: string): void {
    if (confirm(`Supprimer le tournoi « ${name} » de cet appareil ?`)) void this.svc.remove(id);
  }
}
