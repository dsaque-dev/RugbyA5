import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { AccountService, registrationOpen, type TournamentRow } from './account.service';
import { frDate } from './season-calendar';
import { fromLocalInput, toLocalInput, tournamentTitle, tournamentWhen } from './tournament-label';

/** Administrateur : tournois attribués, période d'inscription et publication. */
@Component({
  selector: 'app-tournaments-admin',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (message()) { <p class="banner">{{ message() }}</p> }
    <label>Rechercher <input [value]="search()" (input)="search.set(val($event))" placeholder="D5, féria, club…" /></label>
    <p class="muted">{{ shown().length }} tournoi(s)</p>
    <table class="calendar clubs">
      <thead><tr><th>Tournoi</th><th>Inscriptions</th><th></th></tr></thead>
      <tbody>
        @for (t of shown(); track t.id) {
          @if (editing() === t.id) {
            <tr>
              <td>{{ title(t) }}<br /><span class="muted">{{ when(t) }}{{ t.clubs ? ' · ' + t.clubs.name : '' }}</span></td>
              <td>
                <label>Ouverture <input type="datetime-local" [value]="opens()" (input)="opens.set(val($event))" /></label>
                <label>Clôture <input type="datetime-local" [value]="closes()" (input)="closes.set(val($event))" /></label>
                <label class="inline"><input type="checkbox" [checked]="published()" (change)="published.set(check($event))" /> Publié : visible par tous (inscriptions, programme, scores)</label>
              </td>
              <td class="actions">
                <button type="button" class="primary" [disabled]="!closes() && published()" (click)="save(t)">Enregistrer</button>
                <button type="button" class="link" (click)="editing.set(null)">Annuler</button>
              </td>
            </tr>
          } @else {
            <tr>
              <td>{{ title(t) }}<br /><span class="muted">{{ when(t) }}{{ t.clubs ? ' · ' + t.clubs.name : '' }}</span></td>
              <td>{{ state(t) }}<br /><span class="muted">{{ count(t.id) }} inscrite(s)</span></td>
              <td class="actions"><button type="button" class="link" (click)="edit(t)">Modifier</button></td>
            </tr>
          }
        }
      </tbody>
    </table>
  `,
})
export class TournamentsAdmin {
  private readonly acc = inject(AccountService);
  protected readonly title = tournamentTitle;
  protected readonly when = tournamentWhen;
  protected readonly search = signal('');
  protected readonly editing = signal<string | null>(null);
  protected readonly opens = signal('');
  protected readonly closes = signal('');
  protected readonly published = signal(false);
  protected readonly message = signal('');

  protected readonly shown = computed(() => {
    const q = this.search().trim().toLowerCase();
    return this.acc.tournaments().filter((t) => !q || `${tournamentTitle(t)} ${t.clubs?.name ?? ''}`.toLowerCase().includes(q));
  });

  protected val(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }

  protected check(e: Event): boolean {
    return (e.target as HTMLInputElement).checked;
  }

  protected count(id: string): number {
    return this.acc.registrations().filter((r) => r.tournament_id === id).length;
  }

  protected state(t: TournamentRow): string {
    if (!t.published) return 'Non publié';
    if (!t.registration_closes_at) return 'Publié, sans période d\'inscription';
    if (registrationOpen(t)) return `Ouvertes jusqu'au ${frDate(t.registration_closes_at.slice(0, 10))}`;
    return new Date(t.registration_closes_at) < new Date() ? 'Clôturées' : `Ouvrent le ${frDate((t.registration_opens_at ?? '').slice(0, 10))}`;
  }

  protected edit(t: TournamentRow): void {
    this.message.set('');
    this.editing.set(t.id);
    this.opens.set(toLocalInput(t.registration_opens_at));
    this.closes.set(toLocalInput(t.registration_closes_at));
    this.published.set(t.published);
  }

  protected async save(t: TournamentRow): Promise<void> {
    const err = await this.acc.updateTournament(t.id, {
      registration_opens_at: fromLocalInput(this.opens()),
      registration_closes_at: fromLocalInput(this.closes()),
      published: this.published(),
    });
    this.message.set(err ?? '');
    if (!err) this.editing.set(null);
  }
}
