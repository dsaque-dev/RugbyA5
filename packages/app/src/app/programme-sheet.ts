import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { TEAM_CATEGORIES } from './account.service';
import { buildSheet } from './programme';
import { TournamentService } from './tournament.service';

/** Feuille « programme sportif » de la ligue : poules, phase finale et tableau des matchs par terrain. */
@Component({
  selector: 'app-programme-sheet',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (sheet(); as s) {
      <div class="sheet">
        <header class="sheet-head">
          @for (l of headerLines(); track l) { <div>{{ l }}</div> }
        </header>

        <h3 class="band">Phase de brassage</h3>
        <div class="two">
          @for (p of s.pools; track p.id) {
            <table class="sheet-table">
              <thead><tr><th></th><th>POULE {{ p.id }}</th><th>Nb arbitrage</th></tr></thead>
              <tbody>
                @for (t of p.teams; track $index) {
                  <tr><td class="n">{{ $index + 1 }}</td><td>{{ t.name }}</td><td class="c">{{ t.refereeing ? 'x' + t.refereeing : '' }}</td></tr>
                }
              </tbody>
            </table>
          }
        </div>

        @if (s.finals.length > 0) {
          <h3 class="band">Phase finale</h3>
          <div class="two">
            @for (g of s.finals; track g.title) {
              <table class="sheet-table">
                <thead><tr><th></th><th>{{ g.title }}</th><th>Nb arbitrage</th></tr></thead>
                <tbody>
                  @for (r of g.rows; track r.label) {
                    <tr><td class="n">{{ r.n }}</td><td>{{ r.label }}{{ r.name ? ' · ' + r.name : '' }}</td><td class="c">{{ r.refereeing ? 'x' + r.refereeing : '' }}</td></tr>
                  }
                </tbody>
              </table>
            }
          </div>
        }

        <div class="two fields">
          @for (f of s.fields; track f.field) {
            <div class="field">
              <h3 class="band">{{ f.title }}</h3>
              <table class="sheet-table matches">
                <thead><tr><th>Heures</th><th>Catégorie</th><th>Durée</th><th>Match</th><th>Équipe 1</th><th>Équipe 2</th><th>Arbitres</th></tr></thead>
                <tbody>
                  @for (r of f.rows; track $index) {
                    @if (r.startsPlacement) { <tr class="sep"><td colspan="7">établissement des classements</td></tr> }
                    <tr [class.placement]="r.placement">
                      <td>{{ r.time }}</td><td>{{ r.category }}</td><td>{{ r.duration }}</td><td class="c">{{ r.number }}</td>
                      <td>{{ r.home }}</td><td>{{ r.away }}</td><td>{{ r.referee }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </div>
        <button type="button" class="link no-print" (click)="print()">Imprimer la feuille</button>
      </div>
    }
  `,
})
export class ProgrammeSheet {
  protected readonly svc = inject(TournamentService);

  protected readonly sheet = computed(() => {
    const setup = this.svc.setup();
    const state = this.svc.state();
    return setup && state ? buildSheet(setup, state) : null;
  });

  /** « RUGBY À 5 - CHAMPIONNAT IDF 26/27 », « Date n°3 - 08/11/2026 - Gennevilliers », catégorie. */
  protected readonly headerLines = computed(() => {
    const t = this.svc.current();
    if (!t) return [];
    const season = t.season ? ` ${t.season.slice(2, 4)}/${t.season.slice(7, 9)}` : '';
    const n = t.dateLabel?.slice(1);
    const when = t.dateLabel ? `${t.dateLabel.startsWith('F') ? 'Féria' : 'Date'} n°${n}` : '';
    const [y, m, d] = t.date.split('-');
    const line2 = [when, `${d}/${m}/${y}`, t.host].filter(Boolean).join(' - ');
    return [`RUGBY À 5 - CHAMPIONNAT IDF${season}`, line2, t.category ? (TEAM_CATEGORIES[t.category] ?? '') : t.formatKey.startsWith('feria') ? 'Féria' : t.name].filter(Boolean);
  });

  protected print(): void {
    window.print();
  }
}
