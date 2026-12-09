import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { AccountService, TEAM_CATEGORIES } from './account.service';
import { sheetSignatureState } from './signature';
import { SHEET_STATUS, sheetWarnings } from './match-sheet';
import { SheetEditor } from './sheet-editor';
import { tournamentTitle, tournamentWhen } from './tournament-label';

/** Club organisateur (ou administrateur) : feuilles de match des équipes inscrites, à vérifier. */
@Component({
  selector: 'app-sheets-organizer',
  imports: [SheetEditor],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (g of groups(); track g.id) {
      <h3>{{ g.title }} <small class="muted">{{ g.when }}</small></h3>
      @for (r of g.rows; track r.id) {
        <div class="reg">
          <span><strong>{{ r.team }}</strong> <span class="muted">({{ r.club }} · {{ r.categoryLabel }})</span></span>
          <span class="status">{{ r.status }}</span>
          @if (r.signature === 'outdated') { <span class="warn">Signature caduque</span> } @else if (r.signature === 'none' && r.sent) { <span class="warn">Non signée</span> }
          <span class="muted">{{ r.count }} joueur(s){{ r.warnings ? ' · ' + r.warnings + ' alerte(s)' : '' }}</span>
          <button type="button" class="link" (click)="toggle(r.id)">{{ open() === r.id ? 'Fermer' : 'Ouvrir' }}</button>
        </div>
        @if (open() === r.id) { <app-sheet-editor [tournamentId]="r.tournamentId" [teamId]="r.teamId" [category]="r.category" [canVerify]="true" /> }
      }
    } @empty {
      <p class="muted">Aucune équipe inscrite dans tes tournois pour l'instant.</p>
    }
  `,
})
export class SheetsOrganizer {
  private readonly acc = inject(AccountService);
  /** Limite la liste à un seul tournoi (fiche tournoi). */
  readonly tournamentId = input<string>();
  protected readonly open = signal<string | null>(null);

  protected readonly groups = computed(() => {
    const regs = this.acc.registrations().filter((r) => r.status === 'registered' || r.status === 'accepted');
    return this.acc
      .tournaments()
      .filter((t) => !this.tournamentId() || t.id === this.tournamentId())
      .slice()
      .sort((a, b) => a.date.localeCompare(b.date))
      .flatMap((t) => {
        const rows = regs
          .filter((r) => r.tournament_id === t.id)
          .flatMap((r) => {
            const team = this.acc.teams().find((x) => x.id === r.team_id);
            if (!team) return [];
            const sheet = this.acc.sheets().find((s) => s.tournament_id === t.id && s.team_id === team.id);
            return [{
              id: r.id,
              tournamentId: t.id,
              teamId: team.id,
              team: team.name,
              club: team.club.name,
              category: r.category,
              categoryLabel: TEAM_CATEGORIES[r.category] ?? r.category,
              status: sheet ? SHEET_STATUS[sheet.status] : 'Non commencée',
              signature: sheet ? sheetSignatureState(sheet) : 'none',
              sent: !!sheet && sheet.status !== 'draft',
              count: sheet ? sheet.players.length : 0,
              warnings: sheet ? sheetWarnings(r.category, sheet, t.date).length : 0,
            }];
          });
        return rows.length > 0 ? [{ id: t.id, title: tournamentTitle(t), when: tournamentWhen(t), rows }] : [];
      });
  });

  protected toggle(id: string): void {
    this.open.update((o) => (o === id ? null : id));
  }
}
