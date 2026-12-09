import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { AccountService } from './account.service';
import { ConfirmService } from './confirm';
import { frDate } from './season-calendar';
import { countsForRegional, isComplete } from './regional-results';
import { TournamentService } from './tournament.service';

/** Clôture du tournoi par l'organisateur, validation des résultats par l'administrateur. */
@Component({
  selector: 'app-tournament-closure',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (row(); as t) {
      @if (t.results_validated_at) {
        <p class="picked">✓ Résultats validés le {{ day(t.results_validated_at) }}.
          @if (acc.isAdmin()) { <button type="button" class="link" (click)="reopen(t.id)">Rouvrir le tournoi</button> }</p>
      } @else if (t.closed_at) {
        <p class="banner">Tournoi clôturé le {{ day(t.closed_at) }} : en attente de validation par l'administrateur.
          <button type="button" class="link" (click)="reopen(t.id)">Rouvrir</button></p>
        @if (acc.isAdmin() && !regional()) {
          <button type="button" class="primary" (click)="validate(t.id)">Valider les résultats</button>
        }
      } @else if (complete()) {
        <button type="button" class="primary" (click)="close(t.id)">Clôturer le tournoi</button>
        <span class="muted">Tous les matchs sont joués : les résultats partent chez l'administrateur pour validation.</span>
      } @else {
        <p class="muted">La clôture du tournoi sera possible quand tous les matchs seront joués.</p>
      }
      @if (message()) { <p class="warn">{{ message() }}</p> }
    }
  `,
})
export class TournamentClosure {
  protected readonly acc = inject(AccountService);
  private readonly svc = inject(TournamentService);
  private readonly dialog = inject(ConfirmService);
  protected readonly message = signal('');

  /** Tournoi de la base pour lequel l'utilisateur est organisateur ou administrateur. */
  protected readonly row = computed(() => {
    const id = this.svc.current()?.dbTournamentId;
    const t = id ? this.acc.tournaments().find((x) => x.id === id) : undefined;
    return t && (this.acc.isAdmin() || this.acc.canPrepare(t.id)) ? t : undefined;
  });
  protected readonly complete = computed(() => {
    const st = this.svc.state();
    return !!st && isComplete(st);
  });
  /** Un open compte pour le classement régional : l'administrateur valide en l'y envoyant. */
  protected readonly regional = computed(() => {
    const t = this.svc.current();
    return !!t && countsForRegional(t);
  });

  protected day(iso: string): string {
    return frDate(iso.slice(0, 10));
  }

  protected async close(id: string): Promise<void> {
    if (!(await this.dialog.ask("Clôturer le tournoi ? Les résultats partent chez l'administrateur pour validation. Tu pourras le rouvrir tant qu'ils ne sont pas validés.", 'Clôturer'))) return;
    this.message.set((await this.acc.closeTournament(id)) ?? '');
  }

  protected async reopen(id: string): Promise<void> {
    this.message.set((await this.acc.reopenTournament(id)) ?? '');
  }

  protected async validate(id: string): Promise<void> {
    this.message.set((await this.acc.validateResults(id)) ?? '');
  }
}
