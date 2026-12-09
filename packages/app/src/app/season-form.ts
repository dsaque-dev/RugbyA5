import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { AccountService } from './account.service';
import { SeasonAgenda } from './season-agenda';
import type { AgendaState } from './season-agenda-data';
import { buildSeasonDates, dateLabel, frDate, frWeekend, nextSeasonDraft } from './season-calendar';

@Component({
  selector: 'app-season-form',
  imports: [SeasonAgenda],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (s of acc.seasons(); track s.id) {
      <div class="card static">
        <strong>{{ s.label }}</strong>
        <span>Du {{ fr(s.starts_on) }} au {{ fr(s.ends_on) }}</span>
        <span>Candidatures des clubs jusqu'au {{ s.hosting_offers_close_on ? fr(s.hosting_offers_close_on) : 'non fixé' }}</span>
        <button type="button" class="link" (click)="copyFrom(s)">Préparer la saison suivante à partir de celle-ci</button>
        <table class="calendar">
          <tbody>
            @for (d of sorted(s.season_dates); track d.kind + d.round_number) {
              <tr [class.feria]="d.kind === 'feria'" [class.final]="d.kind === 'final'">
                <th>{{ label(d.kind, d.round_number) }}</th>
                <td>{{ weekend(d.weekend_start) }}</td>
                <td class="muted">{{ d.kind === 'open' ? 'Championnat' : d.kind === 'feria' ? 'Féria' : 'Finales régionales' }}</td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    } @empty {
      <p class="muted">Aucune saison.</p>
    }

    <button type="button" [class.primary]="!adding()" (click)="adding.set(!adding())">{{ adding() ? 'Annuler' : 'Nouvelle saison' }}</button>
    @if (adding()) {
    <h4>Nouvelle saison</h4>
    <label>Intitulé <input [value]="name()" (input)="name.set(val($event))" placeholder="2027/2028" /></label>
    <div class="grid2">
      <label>Début <input type="date" [value]="starts()" (input)="starts.set(val($event))" /></label>
      <label>Fin <input type="date" [value]="ends()" (input)="ends.set(val($event))" /></label>
      <label>Candidatures jusqu'au <input type="date" [value]="closes()" (input)="closes.set(val($event))" /></label>
      <span></span>
      <label>Dates d'open <input type="number" min="0" [value]="openCount()" (input)="openCount.set(count($event))" /></label>
      <label>Dates de féria <input type="number" min="0" [value]="feriaCount()" (input)="feriaCount.set(count($event))" /></label>
    </div>

    <h5>Calendrier</h5>
    <app-season-agenda [starts]="starts()" [ends]="ends()" [opens]="opens()" [ferias]="ferias()" [final]="final()" (changed)="applyAgenda($event)" />
    <details>
    <summary>Saisie date par date</summary>
    <p class="muted">Un samedi par date : le week-end réservé. La demi-journée est choisie plus tard, à l'attribution au club.</p>
    <div class="grid2">
      @for (i of openIndexes(); track i) {
        <label>D{{ i + 1 }} (open) <input type="date" [value]="opens()[i] ?? ''" (input)="setDate('open', i, val($event))" /></label>
      }
      @for (i of feriaIndexes(); track i) {
        <label>F{{ i + 1 }} (féria) <input type="date" [value]="ferias()[i] ?? ''" (input)="setDate('feria', i, val($event))" /></label>
      }
      <label>Finale régionale <input type="date" [value]="final()" (input)="final.set(val($event))" /></label>
    </div>
    </details>

    @for (e of check().errors; track e) { <p class="danger">{{ e }}</p> }
    @if (message()) { <p class="danger">{{ message() }}</p> }
    <button type="button" class="primary" [disabled]="!name() || !starts() || !ends() || check().errors.length > 0" (click)="create()">Créer la saison</button>
    }
  `,
})
export class SeasonForm {
  protected readonly acc = inject(AccountService);
  protected readonly adding = signal(false);
  protected readonly name = signal('');
  protected readonly starts = signal('');
  protected readonly ends = signal('');
  protected readonly closes = signal('');
  protected readonly openCount = signal(10);
  protected readonly feriaCount = signal(6);
  protected readonly opens = signal<string[]>([]);
  protected readonly ferias = signal<string[]>([]);
  protected readonly final = signal('');
  protected readonly message = signal('');

  protected readonly openIndexes = computed(() => Array.from({ length: this.openCount() }, (_, i) => i));
  protected readonly feriaIndexes = computed(() => Array.from({ length: this.feriaCount() }, (_, i) => i));
  protected readonly check = computed(() =>
    buildSeasonDates(
      this.openIndexes().map((i) => this.opens()[i] ?? ''),
      this.feriaIndexes().map((i) => this.ferias()[i] ?? ''),
      this.final(),
      { starts: this.starts(), ends: this.ends() },
    ),
  );

  protected label = dateLabel;
  protected fr = frDate;
  protected weekend = frWeekend;

  protected sorted<T extends { weekend_start: string }>(dates: T[]): T[] {
    return [...dates].sort((a, b) => a.weekend_start.localeCompare(b.weekend_start));
  }

  protected val(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }

  protected count(e: Event): number {
    return Math.max(0, Math.min(30, Math.trunc(+this.val(e)) || 0));
  }

  protected setDate(kind: 'open' | 'feria', i: number, value: string): void {
    const list = kind === 'open' ? this.opens : this.ferias;
    const next = [...list()];
    next[i] = value;
    list.set(next);
  }

  /** Les clics du calendrier remplacent les dates saisies : les nombres de dates suivent. */
  protected applyAgenda(a: AgendaState): void {
    this.opens.set(a.opens);
    this.ferias.set(a.ferias);
    this.final.set(a.final);
    this.openCount.set(a.opens.length);
    this.feriaCount.set(a.ferias.length);
  }

  /** Remplit le formulaire avec la saison suivante : mêmes week-ends décalés d'un an, à ajuster. */
  protected copyFrom(s: Parameters<typeof nextSeasonDraft>[0]): void {
    const d = nextSeasonDraft(s);
    this.name.set(d.label);
    this.starts.set(d.starts_on);
    this.ends.set(d.ends_on);
    this.closes.set(d.hosting_offers_close_on);
    this.openCount.set(d.opens.length);
    this.feriaCount.set(d.ferias.length);
    this.opens.set(d.opens);
    this.ferias.set(d.ferias);
    this.final.set(d.final);
    this.message.set('');
    this.adding.set(true);
  }

  protected async create(): Promise<void> {
    const err = await this.acc.createSeason(
      { label: this.name().trim(), starts_on: this.starts(), ends_on: this.ends(), hosting_offers_close_on: this.closes() },
      this.check().rows,
    );
    this.message.set(err ?? '');
    if (!err) {
      this.name.set('');
      this.opens.set([]);
      this.ferias.set([]);
      this.final.set('');
      this.adding.set(false);
    }
  }
}
