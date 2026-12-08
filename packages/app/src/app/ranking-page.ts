import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { AccountService, TEAM_CATEGORIES } from './account.service';

/** Classement du championnat IDF par catégorie : points, différence d'essais, essais, participations. */
@Component({
  selector: 'app-ranking-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section>
      <h2>Classement du championnat</h2>
      @if (season()) { <p class="muted">Saison {{ season() }}{{ throughRound() ? ' · après la date D' + throughRound() : '' }}</p> }
      <nav class="tabs cats">
        @for (c of categories; track c[0]) {
          <button type="button" [class.active]="category() === c[0]" (click)="category.set(c[0])">{{ c[1] }}</button>
        }
      </nav>
      @if (category() === 'M50') {
        <p class="muted">Pas de classement en mixte +50 : seule la participation est prise en compte.</p>
      } @else {
        <table>
          <thead><tr><th>#</th><th>Équipe</th><th>Pts</th><th>Diff</th><th>Essais</th><th>Part.</th></tr></thead>
          <tbody>
            @for (r of rows(); track r.team_id) {
              <tr>
                <td>{{ r.rank }}</td>
                <td>{{ r.team_name }}<br /><span class="muted">{{ r.club_name }}</span></td>
                <td><strong>{{ r.points }}</strong></td>
                <td>{{ r.tries_diff }}</td>
                <td>{{ r.tries }}</td>
                <td>{{ r.participations }}</td>
              </tr>
            } @empty {
              <tr><td colspan="6" class="muted">Pas encore de classement dans cette catégorie.</td></tr>
            }
          </tbody>
        </table>
        <p class="muted">Points par open : 6, 5, 4, 3, 2 pour les cinq premiers, 1 pour les autres équipes ayant participé. À égalité, la différence d'essais départage.</p>
      }
    </section>
  `,
})
export class RankingPage implements OnInit {
  private readonly acc = inject(AccountService);
  protected readonly categories = Object.entries(TEAM_CATEGORIES);
  protected readonly category = signal('OPEN_M');

  /** Saison la plus récente ayant un classement. */
  private readonly latest = computed(() =>
    this.acc.standings().reduce<{ label: string; starts: string } | null>((best, r) => (!best || r.season_starts_on > best.starts ? { label: r.season_label, starts: r.season_starts_on } : best), null),
  );
  protected readonly season = computed(() => this.latest()?.label ?? '');
  protected readonly rows = computed(() =>
    this.acc
      .standings()
      .filter((r) => r.season_starts_on === this.latest()?.starts && r.category === this.category())
      .sort((a, b) => a.rank - b.rank || a.team_name.localeCompare(b.team_name)),
  );
  protected readonly throughRound = computed(() => Math.max(0, ...this.rows().map((r) => r.through_round)));

  ngOnInit(): void {
    void this.acc.loadStandings();
  }
}
