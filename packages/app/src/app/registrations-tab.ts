import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { ConfirmService } from './confirm';
import { AccountService, registrationOpen, TEAM_CATEGORIES, type Team, type TournamentRow } from './account.service';
import { SHEET_STATUS } from './match-sheet';
import { SheetEditor } from './sheet-editor';
import { frDate } from './season-calendar';
import { tournamentTitle, tournamentWhen } from './tournament-label';

const STATUS: Record<string, string> = { registered: 'Inscrite', accepted: 'Acceptée', waiting: "Liste d'attente", declined: 'Refusée' };

/** Inscription des équipes aux tournois dont les inscriptions sont ouvertes. */
@Component({
  selector: 'app-registrations-tab',
  imports: [SheetEditor],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (message()) { <p class="banner">{{ message() }}</p> }
    <h3>Inscriptions ouvertes</h3>
    @for (t of open(); track t.id) {
      <div class="card static">
        <strong>{{ title(t) }}</strong>
        <span>{{ when(t) }}{{ t.clubs ? ' · ' + t.clubs.name : '' }}</span>
        <span class="muted">Jusqu'au {{ closes(t) }}</span>
        @for (team of eligible(t); track team.id) {
          <div class="reg">
            <span>{{ team.name }} <span class="muted">({{ team.club.name }})</span></span>
            @if (registrationOf(t.id, team.id); as r) {
              <span class="status">{{ status(r.status) }}</span>
              @if (r.status === 'registered') {
                <button type="button" class="link danger" (click)="cancel(r.id)">Annuler</button>
              } @else {
                <span class="muted">Pour changer, contacte l'administrateur.</span>
              }
            } @else {
              <button type="button" class="primary" (click)="register(t.id, team.id)">Inscrire</button>
            }
          </div>
        } @empty {
          <span class="muted">Aucune de tes équipes n'est dans cette catégorie.</span>
        }
      </div>
    } @empty {
      <p class="muted">Aucune inscription ouverte pour le moment.</p>
    }

    <h3>Mes inscriptions</h3>
    @for (r of mine(); track r.id) {
      <div class="reg">
        <span><strong>{{ r.team.name }}</strong> · {{ r.title }} <span class="muted">· {{ r.when }}</span></span>
        <span class="status">{{ status(r.status) }}</span>
        @if (r.status === 'registered' || r.status === 'accepted') {
          <button type="button" class="link" (click)="toggleSheet(r.id)">Feuille de match · {{ sheetStatus(r.tournamentId, r.teamId) }}</button>
        }
      </div>
      @if (openSheet() === r.id) { <span [id]="'sheet-' + r.id"></span><app-sheet-editor [tournamentId]="r.tournamentId" [teamId]="r.teamId" [category]="r.category" /> }
    } @empty {
      <p class="muted">Aucune inscription.</p>
    }
  `,
})
export class RegistrationsTab implements OnInit {
  private readonly acc = inject(AccountService);
  private readonly dialog = inject(ConfirmService);
  protected readonly message = signal('');
  protected readonly openSheet = signal<string | null>(null);
  protected readonly title = tournamentTitle;
  protected readonly when = tournamentWhen;

  protected readonly open = computed(() => this.acc.tournaments().filter((t) => t.published && registrationOpen(t)));

  protected readonly mine = computed(() =>
    this.acc
      .registrations()
      .flatMap((r) => {
        const t = this.acc.tournaments().find((x) => x.id === r.tournament_id);
        const team = this.acc.teams().find((x) => x.id === r.team_id);
        return t && team ? [{ id: r.id, tournamentId: r.tournament_id, teamId: r.team_id, category: r.category, status: r.status, team, title: tournamentTitle(t), when: tournamentWhen(t), date: t.date }] : [];
      })
      .sort((a, b) => a.date.localeCompare(b.date)),
  );

  /** Arrivée depuis l'accueil : déplie la feuille demandée et y amène l'écran. */
  ngOnInit(): void {
    const jump = this.acc.jump();
    this.acc.jump.set(null);
    if (!jump?.tournamentId) return;
    const reg = this.acc.registrations().find((r) => r.tournament_id === jump.tournamentId && r.team_id === jump.teamId);
    if (!reg) return;
    this.openSheet.set(reg.id);
    setTimeout(() => document.getElementById(`sheet-${reg.id}`)?.scrollIntoView({ block: 'start' }), 0);
  }

  protected toggleSheet(id: string): void {
    this.openSheet.update((o) => (o === id ? null : id));
  }

  protected sheetStatus(tournamentId: string, teamId: string): string {
    const s = this.acc.sheets().find((x) => x.tournament_id === tournamentId && x.team_id === teamId);
    return s ? (SHEET_STATUS[s.status] ?? '').toLowerCase() : 'à remplir';
  }

  protected eligible(t: TournamentRow): Team[] {
    return this.acc.teams().filter((team) => t.category === null || team.category === t.category);
  }

  protected registrationOf(tournamentId: string, teamId: string) {
    return this.acc.registrations().find((r) => r.tournament_id === tournamentId && r.team_id === teamId);
  }

  protected closes(t: TournamentRow): string {
    return t.registration_closes_at ? frDate(t.registration_closes_at.slice(0, 10)) : '';
  }

  protected status(code: string): string {
    return STATUS[code] ?? code;
  }

  protected categoryLabel(code: string): string {
    return TEAM_CATEGORIES[code] ?? code;
  }

  protected async register(tournamentId: string, teamId: string): Promise<void> {
    this.message.set((await this.acc.register(tournamentId, teamId)) ?? '');
  }

  protected async cancel(id: string): Promise<void> {
    if (!(await this.dialog.ask("Annuler l'inscription de cette équipe ?", "Annuler l'inscription", true))) return;
    this.message.set((await this.acc.cancelRegistration(id)) ?? '');
  }
}
