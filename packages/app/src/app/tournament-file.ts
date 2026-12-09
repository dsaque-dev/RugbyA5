import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { AccountService } from './account.service';
import { ScorersTab } from './scorers-tab';
import { SheetsOrganizer } from './sheets-organizer';
import { tournamentTitle, tournamentWhen } from './tournament-label';
import { PHASE_LABEL, tournamentPhase } from './tournament-phase';

/** Fiche d'un tournoi pour son organisateur ou l'administrateur : état, liste de préparation, feuilles, lieu et table de marque au même endroit. */
@Component({
  selector: 'app-tournament-file',
  imports: [ScorersTab, SheetsOrganizer],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (t(); as t) {
      <section class="tournament-file">
        <h2>{{ title() }} <small class="muted">{{ when() }}</small></h2>
        <p><span class="phase" [attr.data-phase]="phase()">{{ phaseLabel() }}</span>
          <span class="muted">{{ t.clubs ? t.clubs.name : 'club à désigner' }}{{ t.venue ? ' · ' + t.venue : '' }}</span></p>
        <h3>À préparer</h3>
        <ul class="checklist">
          @for (c of checklist(); track c.text) {
            <li [class.done]="c.done"><span aria-hidden="true">{{ c.done ? '✓' : '☐' }}</span> {{ c.text }}</li>
          }
        </ul>
        <p>
          @if (!hasProgram()) { <button type="button" class="primary" (click)="prepare.emit(t.id)">Préparer le programme</button> }
          @if (hasProgram() && acc.canEnter(t.id)) { <button type="button" class="primary" (click)="enter.emit(t.id)">Ouvrir pour saisir les scores</button> }
          <button type="button" class="link" (click)="back.emit()">← Retour aux tournois</button>
        </p>
        <details open>
          <summary>Feuilles de match</summary>
          <app-sheets-organizer [tournamentId]="t.id" />
        </details>
        <details>
          <summary>Lieu et table de marque</summary>
          <app-scorers-tab [tournamentId]="t.id" />
        </details>
      </section>
    }
  `,
})
export class TournamentFile {
  protected readonly acc = inject(AccountService);
  readonly tournamentId = input.required<string>();
  readonly prepare = output<string>();
  readonly enter = output<string>();
  readonly back = output<void>();

  protected readonly t = computed(() => this.acc.tournaments().find((x) => x.id === this.tournamentId()));
  protected readonly title = computed(() => (this.t() ? tournamentTitle(this.t()!) : ''));
  protected readonly when = computed(() => (this.t() ? tournamentWhen(this.t()!) : ''));
  protected readonly hasProgram = computed(() => !!this.acc.publicTournaments().find((x) => x.id === this.tournamentId())?.live);
  private readonly regs = computed(() => this.acc.registrations().filter((r) => r.tournament_id === this.tournamentId()));
  private readonly kept = computed(() => this.regs().filter((r) => r.status === 'accepted'));
  private readonly active = computed(() => this.regs().filter((r) => r.status === 'registered' || r.status === 'accepted'));

  protected readonly phase = computed(() => {
    const t = this.t();
    return t
      ? tournamentPhase({ hasClub: !!t.clubs, registration_opens_at: t.registration_opens_at, registration_closes_at: t.registration_closes_at, keptTeams: this.kept().length, hasProgram: this.hasProgram(), date: t.date, closedAt: t.closed_at }, new Date().toISOString().slice(0, 10))
      : 'to_assign';
  });
  protected readonly phaseLabel = computed(() => PHASE_LABEL[this.phase()]);

  /** Liste de préparation : chaque ligne est cochée d'après l'état réel du tournoi. */
  protected readonly checklist = computed(() => {
    const t = this.t();
    if (!t) return [];
    const sheets = this.acc.sheets().filter((s) => s.tournament_id === t.id && this.active().some((r) => r.team_id === s.team_id));
    const received = sheets.filter((s) => s.status !== 'draft').length;
    const verified = sheets.filter((s) => s.status === 'verified').length;
    const teams = this.kept().length || this.active().length;
    return [
      { done: !!t.clubs, text: t.clubs ? `Club organisateur : ${t.clubs.name}` : 'Club organisateur à désigner' },
      { done: !!t.venue, text: t.venue ? `Lieu renseigné : ${t.venue}` : 'Lieu à renseigner (section « Lieu et table de marque »)' },
      { done: this.kept().length > 0, text: this.kept().length > 0 ? `${this.kept().length} équipes retenues sur ${this.regs().length} inscriptions` : `${this.regs().length} inscription(s) : sélection à faire par l'administrateur` },
      { done: teams > 0 && verified === teams, text: `Feuilles : ${received} reçue(s) sur ${teams}, dont ${verified} vérifiée(s)` },
      { done: this.hasProgram(), text: this.hasProgram() ? 'Programme créé' : 'Programme à créer' },
    ];
  });
}
