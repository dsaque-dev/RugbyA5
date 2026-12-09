import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { AccountService, TEAM_CATEGORIES, type Season } from './account.service';
import { attributionGrid, type GridCell } from './attribution-grid-data';
import { ConfirmService } from './confirm';
import { dateLabel, frWeekend } from './season-calendar';
import { registrationWindow } from './tournament-label';

/** Grille d'attribution : une ligne par date, une colonne par catégorie ; chaque case dit qui accueille ou combien de clubs sont candidats. */
@Component({
  selector: 'app-attribution-grid',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h3>Grille d'attribution <small class="muted">{{ progress().done }}/{{ progress().total }} attribués</small></h3>
    @if (message()) { <p class="banner">{{ message() }}</p> }
    <div class="grid-scroll">
      <table class="calendar clubs attribution">
        <thead><tr><th>Date</th>@for (c of columns; track c.code) { <th>{{ c.label }}</th> }<th>Féria</th></tr></thead>
        <tbody>
          @for (row of rows(); track row.dateId) {
            <tr>
              <th>{{ row.label }}<br /><span class="muted">{{ row.weekend }}</span>
                <br /><button type="button" class="link" (click)="openDate(row.dateId, row.label)" [attr.aria-label]="'Ouvrir les inscriptions de ' + row.label">Ouvrir les inscriptions</button></th>
              @for (cell of row.cells; track $index) {
                <td>
                  @if (cell) {
                    <button type="button" class="cell" [class.done]="!!cell.host" [class.pending]="!cell.host && cell.candidates > 0" [class.active]="isSelected(cell)" (click)="select(cell)" [attr.aria-label]="row.label + ' ' + cell.title + ' : ' + cell.text">{{ cell.text }}</button>
                  } @else { <span class="muted">·</span> }
                </td>
              }
            </tr>
          }
        </tbody>
      </table>
    </div>

    @if (selected(); as cell) {
      <section class="card static attribution-panel">
        <h4>{{ cell.dateLabel }} · {{ cell.title }} <small class="muted">{{ cell.host ? 'Accueilli par ' + cell.host : 'Pas de club' }}</small></h4>
        @for (o of cell.offers; track o.id) {
          <div class="reg">
            <span>{{ o.clubName }} <span class="muted">{{ o.wish }}</span></span>
            <button type="button" class="primary" (click)="acceptOffer(o.id)">Attribuer</button>
          </div>
        } @empty {
          <p class="muted">Aucune candidature en attente.</p>
        }
        <h5>Attribuer directement à un club</h5>
        <div class="two fields">
          <label>Club
            <select (change)="clubId.set(val($event))">
              <option value="">— choisir —</option>
              @for (c of acc.clubs(); track c.id) { <option [value]="c.id" [selected]="c.id === clubId()">{{ c.name }}</option> }
            </select>
          </label>
          <label>Jour
            <select (change)="day.set(dayOf($event))"><option value="saturday">Samedi</option><option value="sunday">Dimanche</option></select>
          </label>
          <label>Demi-journée
            <select (change)="half.set(halfOf($event))"><option value="morning">Matin</option><option value="afternoon">Après-midi</option></select>
          </label>
        </div>
        <button type="button" class="primary" [disabled]="!clubId()" (click)="assign(cell)">{{ cell.host ? 'Changer de club' : 'Attribuer' }}</button>
        <button type="button" class="link" (click)="selectedKey.set('')">Fermer</button>
      </section>
    }
  `,
})
export class AttributionGrid {
  protected readonly acc = inject(AccountService);
  private readonly dialog = inject(ConfirmService);
  readonly season = input.required<Season>();
  protected readonly columns = Object.entries(TEAM_CATEGORIES).map(([code, label]) => ({ code, label }));
  protected readonly message = signal('');
  protected readonly selectedKey = signal('');
  protected readonly clubId = signal('');
  protected readonly day = signal<'saturday' | 'sunday'>('saturday');
  protected readonly half = signal<'morning' | 'afternoon'>('morning');

  private readonly data = computed(() => attributionGrid(this.season(), this.acc.tournaments(), this.acc.offers(), this.acc.clubs()));
  protected readonly progress = computed(() => this.data().progress);
  protected readonly rows = computed(() =>
    this.data().rows.map((r) => ({ ...r, label: dateLabel(r.kind, r.round), weekend: frWeekend(r.weekend) })),
  );
  protected readonly selected = computed<GridCell | null>(() => {
    for (const r of this.data().rows) for (const c of r.cells) if (c && c.key === this.selectedKey()) return c;
    return null;
  });

  protected isSelected(c: GridCell): boolean {
    return c.key === this.selectedKey();
  }

  protected select(c: GridCell): void {
    this.selectedKey.set(c.key === this.selectedKey() ? '' : c.key);
    this.message.set('');
  }

  protected val(e: Event): string {
    return (e.target as HTMLSelectElement).value;
  }

  protected dayOf(e: Event): 'saturday' | 'sunday' {
    return this.val(e) === 'saturday' ? 'saturday' : 'sunday';
  }

  protected halfOf(e: Event): 'morning' | 'afternoon' {
    return this.val(e) === 'afternoon' ? 'afternoon' : 'morning';
  }

  /** Ouvre les inscriptions de tous les tournois attribués de cette date : ouverture maintenant, clôture 7 jours avant à 23 h 59, tournoi publié. */
  protected async openDate(dateId: string, label: string): Promise<void> {
    const todo = this.acc.tournaments().filter((t) => t.season_date_id === dateId && t.clubs && !t.published);
    const windows = todo.map((t) => ({ t, w: registrationWindow(t.date, 7) })).filter((x) => x.w.closes);
    if (windows.length === 0) {
      this.message.set(`${label} : aucun tournoi attribué à ouvrir (déjà ouverts, sans club, ou clôture déjà passée). Pour une date trop proche, ouvre le tournoi à la main : Administration › Tournois › Modifier, avec ta propre date de clôture.`);
      return;
    }
    if (!(await this.dialog.ask(`Ouvrir les inscriptions de ${windows.length} tournoi(s) de ${label}, clôture 7 jours avant à 23 h 59, et les publier ?`, 'Ouvrir'))) return;
    let err: string | null = null;
    const groups = new Map<string, string[]>();
    for (const { t, w } of windows) groups.set(w.closes!, [...(groups.get(w.closes!) ?? []), t.id]);
    for (const [closes, ids] of groups) {
      err = await this.acc.updateTournaments(ids, { registration_opens_at: windows[0]!.w.opens, registration_closes_at: closes, published: true });
      if (err) break;
    }
    this.message.set(err ?? `${label} : inscriptions ouvertes pour ${windows.length} tournoi(s).`);
  }

  protected async assign(c: GridCell): Promise<void> {
    this.message.set((await this.acc.assignClub(c.dateId, c.category, this.clubId(), this.day(), this.half())) ?? `${c.title} attribué.`);
  }

  protected async acceptOffer(id: string): Promise<void> {
    const o = this.acc.offers().find((x) => x.id === id);
    if (!o) return;
    this.message.set((await this.acc.acceptOffer(o, o.preferred_day || 'sunday', (o.preferred_half_day || 'morning') as 'morning' | 'afternoon')) ?? `Tournoi attribué à ${o.clubs?.name ?? 'ce club'}.`);
  }
}
