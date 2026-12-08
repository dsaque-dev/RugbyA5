import { ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { AccountService } from './account.service';
import { emptyPlayer, SHEET_STATUS, sheetWarnings, sexFromLicence, type SheetPlayer } from './match-sheet';

/** Feuille de match d'une équipe : liste des joueurs, alertes de composition, envoi et vérification. */
@Component({
  selector: 'app-sheet-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (message()) { <p class="banner">{{ message() }}</p> }
    <p class="muted">
      Feuille {{ statusLabel() }}{{ sheet()?.verified_at ? ' le ' + sheet()!.verified_at!.slice(0, 10) : '' }}.
      @if (locked()) { Elle est vérifiée par le club organisateur : plus modifiable. }
    </p>
    <table class="calendar clubs sheet-players">
      <thead><tr><th>Nom</th><th>Prénom</th><th>Licence (13 chiffres)</th><th></th></tr></thead>
      <tbody>
        @for (p of rows(); track $index) {
          <tr>
            <td><input [value]="p.last_name" [disabled]="locked()" (input)="edit($index, 'last_name', val($event))" aria-label="Nom" /></td>
            <td><input [value]="p.first_name" [disabled]="locked()" (input)="edit($index, 'first_name', val($event))" aria-label="Prénom" /></td>
            <td><input [value]="p.licence" inputmode="numeric" [disabled]="locked()" (input)="edit($index, 'licence', val($event))" aria-label="Licence" />
              <span class="muted">{{ sex(p) }}</span></td>
            <td class="actions">@if (!locked()) { <button type="button" class="link danger" (click)="remove($index)">Retirer</button> }</td>
          </tr>
        }
      </tbody>
    </table>
    @if (!locked()) { <button type="button" (click)="add()">Ajouter un joueur</button> }
    <p class="muted">{{ count() }} joueur(s)</p>
    @for (w of warnings(); track w) { <p class="warn">{{ w }}</p> }
    @if (!locked()) {
      <button type="button" (click)="save('keep')">Enregistrer</button>
      @if (!canVerify() && sheet()?.status !== 'submitted') {
        <button type="button" class="primary" (click)="save('submitted')">Envoyer au club organisateur</button>
      }
    }
    @if (canVerify() && sheet(); as s) {
      @if (s.status === 'verified') {
        <button type="button" (click)="setStatus('submitted')">Rouvrir la feuille</button>
      } @else {
        <button type="button" class="primary" (click)="setStatus('verified')">Marquer comme vérifiée</button>
      }
    }
  `,
})
export class SheetEditor {
  private readonly acc = inject(AccountService);
  readonly tournamentId = input.required<string>();
  readonly teamId = input.required<string>();
  /** Catégorie jouée ce jour-là (règles de composition). */
  readonly category = input.required<string>();
  /** Organisateur ou administrateur : peut corriger, vérifier et rouvrir. */
  readonly canVerify = input(false);

  protected readonly message = signal('');
  protected readonly sheet = computed(() => this.acc.sheets().find((s) => s.tournament_id === this.tournamentId() && s.team_id === this.teamId()));
  protected readonly rows = linkedSignal<SheetPlayer[]>(() => {
    const p = this.sheet()?.players;
    return p && p.length > 0 ? p.map((x) => ({ ...x })) : [emptyPlayer()];
  });
  protected readonly locked = computed(() => this.sheet()?.status === 'verified' && !this.canVerify());
  protected readonly warnings = computed(() => sheetWarnings(this.category(), this.rows()));
  protected readonly count = computed(() => this.rows().filter((p) => p.last_name.trim() || p.first_name.trim() || p.licence.trim()).length);
  protected readonly statusLabel = computed(() => (this.sheet() ? (SHEET_STATUS[this.sheet()!.status] ?? '').toLowerCase() : 'non commencée'));

  protected val(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }

  protected sex(p: SheetPlayer): string {
    const s = sexFromLicence(p.licence);
    return s === 'F' ? 'Femme' : s === 'M' ? 'Homme' : '';
  }

  protected edit(i: number, field: keyof SheetPlayer, value: string): void {
    this.rows.update((r) => r.map((p, k) => (k === i ? { ...p, [field]: value } : p)));
  }

  protected add(): void {
    this.rows.update((r) => [...r, emptyPlayer()]);
  }

  protected remove(i: number): void {
    this.rows.update((r) => (r.length > 1 ? r.filter((_, k) => k !== i) : [emptyPlayer()]));
  }

  protected async save(target: 'keep' | 'submitted'): Promise<void> {
    const status = target === 'submitted' ? 'submitted' : (this.sheet()?.status ?? 'draft');
    const err = await this.acc.saveSheet(this.tournamentId(), this.teamId(), this.rows(), status);
    this.message.set(err ?? (target === 'submitted' ? 'Feuille envoyée au club organisateur.' : 'Feuille enregistrée.'));
  }

  /** Vérifie ou rouvre la feuille, en enregistrant ce qui est affiché. */
  protected async setStatus(status: 'submitted' | 'verified'): Promise<void> {
    const err = await this.acc.saveSheet(this.tournamentId(), this.teamId(), this.rows(), status);
    this.message.set(err ?? (status === 'verified' ? 'Feuille vérifiée.' : 'Feuille rouverte.'));
  }
}
