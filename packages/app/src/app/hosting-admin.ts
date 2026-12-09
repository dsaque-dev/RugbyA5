import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { AccountService, TEAM_CATEGORIES, type HostingOffer } from './account.service';
import { AttributionGrid } from './attribution-grid';
import { currentSeason, existingTournament, wishLabel } from './hosting';
import { dateLabel, frWeekend } from './season-calendar';

/** Administrateur : candidatures par date, attribution des tournois, représentants des clubs. */
@Component({
  selector: 'app-hosting-admin',
  imports: [AttributionGrid],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (message()) { <p class="banner">{{ message() }}</p> }
    @if (acc.seasons().length > 1) {
      <label>Saison
        <select (change)="seasonId.set(val($event))">
          @for (x of acc.seasons(); track x.id) { <option [value]="x.id" [selected]="x.id === season()?.id">{{ x.label }}</option> }
        </select>
      </label>
    }
    @if (season(); as s) {
      <p>Saison <strong>{{ s.label }}</strong> · date limite des candidatures :
        <input type="date" [value]="deadline() ?? s.hosting_offers_close_on ?? ''" (input)="deadline.set(val($event))" />
        <button type="button" class="link" (click)="saveDeadline(s.id)">Enregistrer</button></p>
    }
    @if (season(); as s) { <app-attribution-grid [season]="s" /> }
    <h3>Candidatures par date</h3>
    @for (g of groups(); track g.id) {
      <h4>{{ g.label }} · {{ g.weekend }}</h4>
      <table class="calendar clubs">
        <thead><tr><th>Tournoi</th><th>Candidat</th><th>Souhait</th><th></th></tr></thead>
        <tbody>
          @for (row of g.rows; track row.key) {
            @if (row.offers.length === 0) {
              <tr><td>{{ row.title }}<br /><span class="muted">{{ row.host ? 'Accueilli par ' + row.host : 'Pas de club' }}</span></td><td colspan="3" class="muted">Aucune candidature.</td></tr>
            }
            @for (o of row.offers; track o.id; let first = $first) {
              <tr>
                <td>@if (first) { {{ row.title }}<br /><span class="muted">{{ row.host ? 'Accueilli par ' + row.host : 'Pas de club' }}</span> }</td>
                <td>{{ o.clubs?.name }}<br /><span class="muted">{{ o.note }}</span></td>
                <td>{{ wish(o) }}<br /><span class="muted">{{ statusLabel(o.status) }}</span></td>
                <td class="actions">
                  @if (o.status === 'proposed') {
                    @if (!o.preferred_day) {
                      <select (change)="day.set(dayOf($event))"><option value="">Dimanche</option><option value="sunday">Dimanche</option><option value="saturday">Samedi</option></select>
                    }
                    @if (!o.preferred_half_day) {
                      <select (change)="half.set(val($event))"><option value="">Matin</option><option value="morning">Matin</option><option value="afternoon">Après-midi</option></select>
                    }
                    <button type="button" class="primary" (click)="accept(o)">Attribuer</button>
                    <button type="button" class="link" (click)="decline(o.id)">Refuser</button>
                  } @else {
                    <button type="button" class="link danger" (click)="remove(o.id)">Supprimer</button>
                  }
                </td>
              </tr>
            }
          }
        </tbody>
      </table>
    }

    <h3>Représentants des clubs</h3>
    <div class="two fields">
      <label>E-mail du compte <input type="email" [value]="email()" (input)="email.set(val($event))" placeholder="prenom@club.fr" /></label>
      <label>Club
        <select (change)="clubId.set(val($event))">
          <option value="">— choisir —</option>
          @for (c of acc.clubs(); track c.id) { <option [value]="c.id" [selected]="c.id === clubId()">{{ c.name }}</option> }
        </select>
      </label>
    </div>
    <button type="button" class="primary" [disabled]="!email().includes('@') || !clubId()" (click)="addMember()">Ajouter le représentant</button>
    <table class="calendar clubs">
      <thead><tr><th>Club</th><th>Représentant</th><th></th></tr></thead>
      <tbody>
        @for (m of members(); track m.user_id + m.club_id) {
          <tr>
            <td>{{ clubName(m.club_id) }}</td>
            <td>{{ m.profiles?.email }}</td>
            <td class="actions"><button type="button" class="link danger" (click)="removeMember(m.user_id, m.club_id)">Retirer</button></td>
          </tr>
        } @empty {
          <tr><td colspan="3" class="muted">Aucun représentant.</td></tr>
        }
      </tbody>
    </table>
  `,
})
export class HostingAdmin {
  protected readonly acc = inject(AccountService);
  protected readonly message = signal('');
  protected readonly deadline = signal<string | null>(null);
  protected readonly day = signal<'saturday' | 'sunday' | ''>('');
  protected readonly half = signal('');
  protected readonly email = signal('');
  protected readonly clubId = signal('');

  protected readonly seasonId = signal('');
  /** Saison en cours par défaut ; le sélecteur permet de préparer ou de consulter une autre saison. */
  protected readonly season = computed(() => this.acc.seasons().find((s) => s.id === this.seasonId()) ?? currentSeason(this.acc.seasons(), new Date().toISOString().slice(0, 10)));
  protected readonly members = computed(() => this.acc.members().slice().sort((a, b) => this.clubName(a.club_id).localeCompare(this.clubName(b.club_id))));

  /** Par date du calendrier : les tournois (par catégorie) avec leurs candidatures. */
  protected readonly groups = computed(() =>
    (this.season()?.season_dates ?? [])
      .slice()
      .sort((a, b) => a.weekend_start.localeCompare(b.weekend_start))
      .map((d) => {
        const offers = this.acc.offers().filter((o) => o.season_date_id === d.id);
        const tournaments = this.acc.tournaments().filter((t) => t.season_date_id === d.id);
        const categories = new Set<string | null>([...tournaments.map((t) => t.category ?? null), ...offers.map((o) => o.category ?? null)]);
        const rows = [...categories]
          .sort((a, b) => (a ?? '').localeCompare(b ?? ''))
          .map((category) => {
            const t = existingTournament(tournaments, { season_date_id: d.id, category });
            return {
              key: `${d.id}-${category}`,
              title: category ? (TEAM_CATEGORIES[category] ?? category) : 'Féria',
              host: t?.clubs?.name ?? '',
              offers: offers.filter((o) => (o.category ?? null) === category),
            };
          });
        return { id: d.id, label: dateLabel(d.kind, d.round_number), weekend: frWeekend(d.weekend_start), rows };
      })
      .filter((g) => g.rows.some((r) => r.offers.length > 0)),
  );

  protected val(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }

  protected dayOf(e: Event): 'saturday' | 'sunday' | '' {
    const v = this.val(e);
    return v === 'saturday' || v === 'sunday' ? v : '';
  }

  protected wish(o: HostingOffer): string {
    return wishLabel(o.preferred_day, o.preferred_half_day);
  }

  protected statusLabel(status: string): string {
    return status === 'accepted' ? 'Retenue' : status === 'declined' ? 'Non retenue' : 'En attente';
  }

  protected clubName(id: string): string {
    return this.acc.clubs().find((c) => c.id === id)?.name ?? '';
  }

  protected async saveDeadline(seasonId: string): Promise<void> {
    this.message.set((await this.acc.setOffersDeadline(seasonId, this.deadline() ?? this.season()?.hosting_offers_close_on ?? '')) ?? 'Date limite enregistrée.');
  }

  protected async accept(o: HostingOffer): Promise<void> {
    // La proposition du club est respectée : l'administrateur ne choisit que ce que le club a laissé libre.
    const half = (o.preferred_half_day || this.half() || 'morning') as 'morning' | 'afternoon';
    this.message.set((await this.acc.acceptOffer(o, o.preferred_day || this.day() || 'sunday', half)) ?? `Tournoi attribué à ${o.clubs?.name ?? 'ce club'}.`);
  }

  protected async decline(id: string): Promise<void> {
    this.message.set((await this.acc.declineOffer(id)) ?? 'Candidature refusée.');
  }

  protected async remove(id: string): Promise<void> {
    this.message.set((await this.acc.withdrawOffer(id)) ?? 'Candidature supprimée.');
  }

  protected async addMember(): Promise<void> {
    const err = await this.acc.addClubMember(this.email(), this.clubId());
    this.message.set(err ?? 'Représentant ajouté.');
    if (!err) this.email.set('');
  }

  protected async removeMember(userId: string, clubId: string): Promise<void> {
    this.message.set((await this.acc.removeClubMember(userId, clubId)) ?? 'Représentant retiré.');
  }
}
