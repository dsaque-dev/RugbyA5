import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { AccountService, TEAM_CATEGORIES, type Team } from './account.service';
import { ConfirmService } from './confirm';

/** Liste d'équipes avec modification ; le changement de club et la suppression sont réservés à l'administrateur. */
@Component({
  selector: 'app-teams-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (message()) { <p class="banner">{{ message() }}</p> }
    <table class="calendar clubs">
      <thead><tr><th>Équipe</th><th>Catégorie</th><th>Club</th><th></th></tr></thead>
      <tbody>
        @for (t of teams(); track t.id) {
          @if (editing() === t.id) {
            <tr>
              <td><input [value]="name()" (input)="name.set(val($event))" /></td>
              <td>
                <select (change)="category.set(val($event))">
                  @for (c of categories; track c[0]) { <option [value]="c[0]" [selected]="c[0] === category()">{{ c[1] }}</option> }
                </select>
              </td>
              <td>
                @if (acc.isAdmin()) {
                  <select (change)="clubId.set(val($event))">
                    @for (c of acc.clubs(); track c.id) { <option [value]="c.id" [selected]="c.id === clubId()">{{ c.name }}</option> }
                  </select>
                } @else {
                  {{ t.club.name }}
                }
              </td>
              <td class="actions">
                <button type="button" class="primary" [disabled]="!name().trim()" (click)="save(t)">Enregistrer</button>
                <button type="button" class="link" (click)="editing.set(null)">Annuler</button>
              </td>
            </tr>
          } @else {
            <tr>
              <td>{{ t.name }}</td>
              <td>{{ labels[t.category] }}</td>
              <td>{{ t.club.name }} <span class="muted">({{ t.club.code }})</span></td>
              <td class="actions">
                <button type="button" class="link" (click)="edit(t)">Modifier</button>
                @if (acc.isAdmin()) { <button type="button" class="link danger" (click)="remove(t)">Supprimer</button> }
              </td>
            </tr>
          }
        } @empty {
          <tr><td colspan="4" class="muted">Aucune équipe.</td></tr>
        }
      </tbody>
    </table>
  `,
})
export class TeamsList {
  protected readonly acc = inject(AccountService);
  readonly teams = input.required<Team[]>();
  /** Une modification ou une suppression est lancée : les messages de la page parente deviennent périmés. */
  readonly changed = output<void>();
  private readonly dialog = inject(ConfirmService);
  protected readonly labels = TEAM_CATEGORIES;
  protected readonly categories = Object.entries(TEAM_CATEGORIES);
  protected readonly editing = signal<string | null>(null);
  protected readonly name = signal('');
  protected readonly category = signal('');
  protected readonly clubId = signal('');
  protected readonly message = signal('');

  protected val(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }

  protected edit(t: Team): void {
    this.message.set('');
    this.editing.set(t.id);
    this.name.set(t.name);
    this.category.set(t.category);
    this.clubId.set(t.club.id);
  }

  protected async save(t: Team): Promise<void> {
    this.changed.emit();
    const fields = { name: this.name(), category: this.category(), ...(this.acc.isAdmin() && this.clubId() !== t.club.id ? { club_id: this.clubId() } : {}) };
    const err = await this.acc.updateTeam(t.id, fields);
    this.message.set(err ?? '');
    if (!err) this.editing.set(null);
  }

  protected async remove(t: Team): Promise<void> {
    this.changed.emit();
    if (!(await this.dialog.ask(`Supprimer l'équipe « ${t.name} » (${t.club.name}) ? Ses inscriptions aux tournois seront supprimées aussi.`, 'Supprimer', true))) return;
    this.message.set((await this.acc.deleteTeam(t.id)) ?? '');
  }
}
