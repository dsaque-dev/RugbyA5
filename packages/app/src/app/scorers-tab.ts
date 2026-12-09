import { ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { AccountService } from './account.service';
import { ConfirmService } from './confirm';
import { tournamentTitle, tournamentWhen } from './tournament-label';

/** Table de marque : l'administrateur et le club organisateur désignent les comptes qui saisissent les scores d'un tournoi. */
@Component({
  selector: 'app-scorers-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h3>Lieu du tournoi</h3>
    <p class="muted">Terrain ou adresse, affiché publiquement avec le tournoi. À laisser vide tant que le lieu n'est pas connu.</p>
    @if (message()) { <p class="banner">{{ message() }}</p> }
    @if (mine().length === 0) {
      <p class="muted">Tu n'organises aucun tournoi pour l'instant.</p>
    } @else {
      @if (!tournamentId()) {
      <label>Tournoi
        <select (change)="choose(val($event))">
          @for (t of mine(); track t.id) { <option [value]="t.id" [selected]="t.id === current()">{{ title(t) }} · {{ when(t) }}</option> }
        </select>
      </label>
      }
      <label>Lieu <input [value]="venue()" (input)="venue.set(val($event))" maxlength="200" placeholder="Ex. Stade Jean-Bouin, 26 av. du Général Sarrail, Paris 16e" /></label>
      <button type="button" class="primary" [disabled]="!current()" (click)="saveVenue()">Enregistrer le lieu</button>
      <h3>Table de marque</h3>
      <p class="muted">Les comptes désignés peuvent ouvrir le tournoi et saisir les scores, sans pouvoir le modifier. La personne doit s'être connectée une fois à l'appli.</p>
      <ul class="plain">
        @for (s of list(); track s.role_id) {
          <li>{{ s.email }} <button type="button" class="link danger" (click)="remove(s)">Retirer</button></li>
        } @empty {
          <li class="muted">Aucune table de marque désignée.</li>
        }
      </ul>
      <label>E-mail du compte <input type="email" [value]="email()" (input)="email.set(val($event))" placeholder="prenom@club.fr" /></label>
      <button type="button" class="primary" [disabled]="!email().includes('@') || !current()" (click)="add()">Désigner</button>
    }
  `,
})
export class ScorersTab {
  private readonly acc = inject(AccountService);
  private readonly dialog = inject(ConfirmService);
  protected readonly message = signal('');
  protected readonly email = signal('');
  protected readonly list = signal<{ role_id: string; email: string }[]>([]);
  private readonly chosen = signal('');
  /** Limite à un seul tournoi (fiche tournoi). */
  readonly tournamentId = input<string>();
  protected readonly mine = computed(() => this.acc.tournaments().filter((t) => this.acc.canPrepare(t.id) && (!this.tournamentId() || t.id === this.tournamentId())));
  protected readonly current = computed(() => this.chosen() || this.mine()[0]?.id || '');
  protected readonly venue = linkedSignal(() => this.mine().find((t) => t.id === this.current())?.venue ?? '');
  protected readonly title = tournamentTitle;
  protected readonly when = tournamentWhen;

  constructor() {
    queueMicrotask(() => void this.reload());
  }

  protected val(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }

  protected choose(id: string): void {
    this.chosen.set(id);
    void this.reload();
  }

  private async reload(): Promise<void> {
    const id = this.current();
    if (!id) return;
    this.list.set(await this.acc.scorers(id));
  }

  protected async saveVenue(): Promise<void> {
    this.message.set((await this.acc.setVenue(this.current(), this.venue())) ?? 'Lieu enregistré.');
  }

  protected async add(): Promise<void> {
    const err = await this.acc.assignScorer(this.current(), this.email());
    this.message.set(err ?? 'Table de marque désignée.');
    if (!err) this.email.set('');
    await this.reload();
  }

  protected async remove(s: { role_id: string; email: string }): Promise<void> {
    if (!(await this.dialog.ask(`Retirer ${s.email} de la table de marque ?`, 'Retirer', true))) return;
    this.message.set((await this.acc.removeScorer(s.role_id)) ?? '');
    await this.reload();
  }
}
