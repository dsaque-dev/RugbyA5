import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { finalRanking } from '@rugby-a5/tournament';
import { AccountService } from './account.service';
import { countsForRegional, isComplete, openResultsFor } from './regional-results';
import { TournamentService } from './tournament.service';

/** Administrateur : envoie le résultat d'un open au classement régional (points 6-5-4-3-2-1, puis différence d'essais). */
@Component({
  selector: 'app-regional-update',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (acc.isAdmin() && eligible()) {
      <h3>Classement régional</h3>
      @if (!complete()) {
        <p class="muted">Disponible quand tous les matchs sont joués.</p>
      } @else if (outcome(); as o) {
        <table>
          <thead><tr><th>Place</th><th>Équipe</th><th>Points</th><th>Diff. essais</th><th>Essais</th></tr></thead>
          <tbody>
            @for (r of o.rows; track r.teamId) {
              <tr><td>{{ r.place }}</td><td>{{ r.name }}</td><td>{{ r.points }}</td><td>{{ r.triesDiff }}</td><td>{{ r.tries }}</td></tr>
            }
          </tbody>
        </table>
        @if (o.skipped.length > 0) {
          <p class="warn">Sans équipe de la base, sans points : {{ o.skipped.join(', ') }}.</p>
        }
        @if (message()) { <p [class]="done() ? 'picked' : 'banner'">{{ message() }}</p> }
        <button type="button" class="primary" [disabled]="o.rows.length === 0" (click)="publish()">
          Envoyer au classement régional ({{ o.category === '' ? '' : 'D' + o.round }})
        </button>
        <p class="muted">Renvoyer le même tournoi remplace ses résultats : le classement est recalculé sans doublon.</p>
      }
    }
  `,
})
export class RegionalUpdate {
  protected readonly acc = inject(AccountService);
  private readonly svc = inject(TournamentService);
  protected readonly message = signal('');
  protected readonly done = signal(false);

  protected readonly eligible = computed(() => {
    const t = this.svc.current();
    return !!t && countsForRegional(t);
  });
  protected readonly complete = computed(() => {
    const st = this.svc.state();
    return !!st && isComplete(st);
  });
  protected readonly outcome = computed(() => {
    const t = this.svc.current();
    const setup = this.svc.setup();
    const st = this.svc.state();
    return t && setup && st ? openResultsFor(t, st, finalRanking(setup, st)) : null;
  });

  protected async publish(): Promise<void> {
    const o = this.outcome();
    if (!o) return;
    const err = await this.acc.publishOpenResult(o);
    const dbId = this.svc.current()?.dbTournamentId;
    // L'envoi au classement vaut validation des résultats par l'administrateur.
    const validation = !err && dbId ? await this.acc.validateResults(dbId) : null;
    this.done.set(!err && !validation);
    this.message.set(err ?? validation ?? 'Classement régional mis à jour, résultats validés.');
  }
}
