import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { AccountService, TEAM_CATEGORIES } from './account.service';
import { currentSeason, offersOpen, wishLabel } from './hosting';
import { dateLabel, frDate, frWeekend } from './season-calendar';

/** Représentant d'un club : propose son club pour accueillir un tournoi et suit ses candidatures. */
@Component({
  selector: 'app-hosting-offers',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (message()) { <p class="banner">{{ message() }}</p> }
    @if (acc.myClubs().length === 0) {
      <p class="muted">Ton compte n'est rattaché à aucun club. Demande à l'administrateur de la ligue de t'ajouter comme représentant de ton club.</p>
    } @else {
      @if (acc.seasons().length > 1) {
        <label>Saison
          <select (change)="seasonId.set(val($event))">
            @for (x of acc.seasons(); track x.id) { <option [value]="x.id" [selected]="x.id === season()?.id">{{ x.label }}</option> }
          </select>
        </label>
      }
      @if (season(); as s) {
        @if (open()) {
          <p class="muted">Saison {{ s.label }} : candidatures ouvertes jusqu'au {{ fr(s.hosting_offers_close_on ?? '') }}. L'administrateur respecte le jour et la demi-journée proposés ; il ne choisit que ce que tu laisses indifférent.</p>
          <div class="two fields">
            @if (acc.myClubs().length > 1) {
              <label>Club
                <select (change)="clubId.set(val($event))">
                  @for (c of acc.myClubs(); track c.id) { <option [value]="c.id" [selected]="c.id === club()">{{ c.name }}</option> }
                </select>
              </label>
            }
            <label>Date
              <select (change)="dateId.set(val($event))">
                <option value="">— choisir —</option>
                @for (d of dates(); track d.id) { <option [value]="d.id" [selected]="d.id === dateId()">{{ d.label }} · {{ d.weekend }}</option> }
              </select>
            </label>
            @if (needsCategory()) {
              <label>Catégorie
                <select (change)="category.set(val($event))">
                  <option value="">— choisir —</option>
                  @for (c of categories; track c[0]) { <option [value]="c[0]" [selected]="c[0] === category()">{{ c[1] }}</option> }
                </select>
              </label>
            }
          </div>
          <div class="two fields">
            <label>Jour souhaité
              <select (change)="day.set(val($event))">
                <option value="">Indifférent</option>
                <option value="saturday" [selected]="day() === 'saturday'">Samedi</option>
                <option value="sunday" [selected]="day() === 'sunday'">Dimanche</option>
              </select>
            </label>
            <label>Demi-journée souhaitée
              <select (change)="half.set(val($event))">
                <option value="">Indifférent</option>
                <option value="morning" [selected]="half() === 'morning'">Matin</option>
                <option value="afternoon" [selected]="half() === 'afternoon'">Après-midi</option>
              </select>
            </label>
          </div>
          <label>Message pour la ligue (facultatif) <input [value]="note()" (input)="note.set(val($event))" placeholder="Terrains, parking, contraintes…" /></label>
          <button type="button" class="primary" [disabled]="!canPropose()" (click)="propose()">Proposer mon club</button>
        } @else {
          <p class="muted">Les candidatures de la saison {{ s.label }} sont closes{{ s.hosting_offers_close_on ? ' depuis le ' + fr(s.hosting_offers_close_on ?? '') : '' }}.</p>
        }
      }
      <h3>Mes candidatures</h3>
      <table class="calendar clubs">
        <thead><tr><th>Date</th><th>Club</th><th>Souhait</th><th>Statut</th><th></th></tr></thead>
        <tbody>
          @for (o of mine(); track o.id) {
            <tr>
              <td>{{ label(o.season_date_id) }}{{ o.category ? ' · ' + categoryName(o.category) : '' }}</td>
              <td>{{ o.clubs?.name }}</td>
              <td>{{ wish(o) }}</td>
              <td>{{ statusLabel(o.status) }}</td>
              <td class="actions">@if (o.status === 'proposed' && open()) { <button type="button" class="link danger" (click)="withdraw(o.id)">Retirer</button> }</td>
            </tr>
          } @empty {
            <tr><td colspan="5" class="muted">Aucune candidature.</td></tr>
          }
        </tbody>
      </table>
    }
  `,
})
export class HostingOffers {
  protected readonly acc = inject(AccountService);
  protected readonly categories = Object.entries(TEAM_CATEGORIES);
  protected readonly message = signal('');
  protected readonly clubId = signal('');
  protected readonly dateId = signal('');
  protected readonly category = signal('');
  protected readonly day = signal('');
  protected readonly half = signal('');
  protected readonly note = signal('');

  /** Saison la plus récente. */
  protected readonly seasonId = signal('');
  protected readonly fr = frDate;
  /** Saison en cours par défaut (et non la plus récente : la suivante peut déjà être créée). */
  protected readonly season = computed(() => this.acc.seasons().find((s) => s.id === this.seasonId()) ?? currentSeason(this.acc.seasons(), new Date().toISOString().slice(0, 10)));
  protected readonly open = computed(() => offersOpen(this.season()?.hosting_offers_close_on ?? null, new Date().toISOString().slice(0, 10)));
  protected readonly club = computed(() => this.clubId() || this.acc.myClubs()[0]?.id || '');
  protected readonly dates = computed(() =>
    (this.season()?.season_dates ?? [])
      .slice()
      .sort((a, b) => a.weekend_start.localeCompare(b.weekend_start))
      .map((d) => ({ id: d.id, kind: d.kind, label: dateLabel(d.kind, d.round_number), weekend: frWeekend(d.weekend_start) })),
  );
  protected readonly needsCategory = computed(() => this.dates().find((d) => d.id === this.dateId())?.kind !== 'feria');
  protected readonly canPropose = computed(() => !!this.club() && !!this.dateId() && (!this.needsCategory() || !!this.category()));
  protected readonly mine = computed(() => this.acc.offers().filter((o) => this.acc.myClubs().some((c) => c.id === o.club_id)));

  protected val(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }

  protected categoryName(code: string): string {
    return TEAM_CATEGORIES[code] ?? code;
  }

  protected wish(o: { preferred_day: string | null; preferred_half_day: string | null }): string {
    return wishLabel(o.preferred_day, o.preferred_half_day);
  }

  protected statusLabel(status: string): string {
    return status === 'accepted' ? 'Retenue' : status === 'declined' ? 'Non retenue' : 'En attente';
  }

  protected label(dateId: string): string {
    const d = this.acc.seasons().flatMap((s) => s.season_dates).find((x) => x.id === dateId);
    return d ? `${dateLabel(d.kind, d.round_number)} · ${frWeekend(d.weekend_start)}` : '';
  }

  protected async propose(): Promise<void> {
    const err = await this.acc.proposeOffer({
      club_id: this.club(),
      season_date_id: this.dateId(),
      category: this.needsCategory() ? this.category() : null,
      preferred_day: (this.day() || null) as 'saturday' | 'sunday' | null,
      preferred_half_day: (this.half() || null) as 'morning' | 'afternoon' | null,
      note: this.note(),
    });
    this.message.set(err ?? 'Candidature envoyée.');
    if (!err) {
      this.dateId.set('');
      this.category.set('');
      this.day.set('');
      this.half.set('');
      this.note.set('');
    }
  }

  protected async withdraw(id: string): Promise<void> {
    this.message.set((await this.acc.withdrawOffer(id)) ?? 'Candidature retirée.');
  }
}
