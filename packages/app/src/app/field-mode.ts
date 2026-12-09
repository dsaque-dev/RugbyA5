import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import type { MatchState, SignRole } from '@rugby-a5/tournament';
import { ConfirmService } from './confirm';
import { fieldNumbers, fieldQueue, nextSignRole } from './field-queue';
import { formatTime } from './formats';
import { SignaturePad } from './signature-pad';
import type { Signature } from './signature';
import { TournamentService } from './tournament.service';

/**
 * Mode terrain : un écran par terrain, gros boutons pour le chrono et la table de marque.
 * Le match en cours se joue (+1 essai), se valide, se signe (capitaines puis arbitre), puis le suivant s'affiche seul.
 */
@Component({
  selector: 'app-field-mode',
  imports: [SignaturePad],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nav class="tabs fields" aria-label="Terrain">
      @for (f of fields(); track f) {
        <button type="button" [class.active]="field() === f" (click)="field.set(f)">Terrain {{ f }}</button>
      }
    </nav>
    @if (current(); as m) {
      <article class="field-match">
        <p class="muted">{{ time(m) }} · {{ m.id }} · {{ m.stage === 'pool' ? 'Poule' : 'Classement' }} · arbitre : {{ referees(m) }}</p>
        @if (m.status === 'played') {
          <h3 class="field-score">{{ name(m.homeId) }} {{ m.homeScore }} - {{ m.awayScore }} {{ name(m.awayId) }}</h3>
          @if (nextRole(m); as role) {
            <p><strong>Signature : {{ roleLabel(m, role) }}</strong> <span class="muted">({{ signedCount(m) }}/3)</span></p>
            <app-signature-pad [label]="roleLabel(m, role)" (signed)="sign(m, role, $event)" (cancelled)="skip(m)" />
            <button type="button" class="link" (click)="skip(m)">Passer les signatures de ce match</button>
          }
        } @else if (m.status === 'needs_sudden_death') {
          <h3 class="field-score">{{ name(m.homeId) }} {{ m.homeScore }} - {{ m.awayScore }} {{ name(m.awayId) }}</h3>
          <p class="warn">Égalité : mort subite. Qui marque ?</p>
          <div class="field-sides">
            <button type="button" class="field-big primary" (click)="svc.suddenDeath(m.id, 'home')">{{ name(m.homeId) }}</button>
            <button type="button" class="field-big primary" (click)="svc.suddenDeath(m.id, 'away')">{{ name(m.awayId) }}</button>
          </div>
        } @else {
          <div class="field-sides">
            <div class="field-side">
              <strong>{{ name(m.homeId) }}</strong>
              <span class="field-count" aria-live="polite">{{ homeTries() }}</span>
              <button type="button" class="field-big primary" (click)="addHome(1)" [attr.aria-label]="'Un essai pour ' + name(m.homeId)">+1 essai</button>
              <button type="button" class="link" (click)="addHome(-1)">−1</button>
            </div>
            <div class="field-side">
              <strong>{{ name(m.awayId) }}</strong>
              <span class="field-count" aria-live="polite">{{ awayTries() }}</span>
              <button type="button" class="field-big primary" (click)="addAway(1)" [attr.aria-label]="'Un essai pour ' + name(m.awayId)">+1 essai</button>
              <button type="button" class="link" (click)="addAway(-1)">−1</button>
            </div>
          </div>
          <button type="button" class="field-big" (click)="validate(m)">Valider le score {{ homeTries() }} - {{ awayTries() }}</button>
          <p>
            <button type="button" class="link" (click)="forfeit(m, 'home')">Forfait {{ name(m.homeId) }}</button>
            <button type="button" class="link" (click)="forfeit(m, 'away')">Forfait {{ name(m.awayId) }}</button>
          </p>
        }
        @if (message()) { <p class="warn">{{ message() }}</p> }
      </article>
      @if (upcoming(); as n) { <p class="muted">Ensuite : {{ name(n.homeId) }} contre {{ name(n.awayId) }} à {{ time(n) }}.</p> }
    } @else {
      @if (waiting(); as w) {
        <p class="warn" role="status">Terrain {{ field() }} : en attente des résultats des autres matchs. Prochain match à {{ time(w) }} ({{ w.stage === 'pool' ? 'poule' : 'classement' }}) : il s'affichera ici dès qu'il sera prêt.</p>
      } @else {
        <p class="muted">Terrain {{ field() }} : plus aucun match à jouer ni à signer.</p>
      }
    }
  `,
})
export class FieldMode {
  protected readonly svc = inject(TournamentService);
  private readonly dialog = inject(ConfirmService);
  protected readonly field = signal(1);
  protected readonly message = signal('');
  private readonly skipped = signal<ReadonlySet<string>>(new Set());
  /** Essais comptés pendant le match, par match, avant la validation. */
  private readonly tries = signal<Record<string, { home: number; away: number }>>({});

  protected readonly matches = computed(() => this.svc.state()?.matches ?? []);
  protected readonly fields = computed(() => fieldNumbers(this.matches()));
  private readonly queue = computed(() => fieldQueue(this.matches(), this.field(), this.skipped()));
  protected readonly current = computed(() => this.queue()[0]);
  protected readonly upcoming = computed(() => this.queue()[1]);
  /** Plus rien de prêt sur ce terrain, mais des matchs attendent encore le résultat d'autres matchs (poule de l'autre terrain). */
  protected readonly waiting = computed(() =>
    this.queue().length > 0 ? undefined : this.matches().filter((m) => m.field === this.field() && m.status === 'waiting').sort((a, b) => a.slot - b.slot)[0],
  );

  protected readonly homeTries = computed(() => this.count('home'));
  protected readonly awayTries = computed(() => this.count('away'));

  private count(side: 'home' | 'away'): number {
    const m = this.current();
    if (!m) return 0;
    return this.tries()[m.id]?.[side] ?? (side === 'home' ? m.homeScore : m.awayScore) ?? 0;
  }

  protected addHome(d: number): void {
    this.bump('home', d);
  }

  protected addAway(d: number): void {
    this.bump('away', d);
  }

  private bump(side: 'home' | 'away', d: number): void {
    const m = this.current();
    if (!m) return;
    const cur = { home: this.homeTries(), away: this.awayTries() };
    cur[side] = Math.max(0, cur[side] + d);
    this.tries.update((t) => ({ ...t, [m.id]: cur }));
  }

  /** Un forfait ne se défait que dans l'onglet Matchs : on demande confirmation. */
  protected async forfeit(m: MatchState, side: 'home' | 'away'): Promise<void> {
    const name = this.name(side === 'home' ? m.homeId : m.awayId);
    if (await this.dialog.ask(`Déclarer le forfait de ${name} ?`, 'Déclarer le forfait', true)) await this.svc.declareForfeit(m.id, side);
  }

  protected async validate(m: MatchState): Promise<void> {
    this.message.set('');
    await this.svc.enterScore(m.id, this.homeTries(), this.awayTries());
    this.tries.update(({ [m.id]: _, ...rest }) => rest);
  }

  protected async sign(m: MatchState, role: SignRole, signature: Signature): Promise<void> {
    this.message.set((await this.svc.sign(m.id, role, signature)) ?? '');
  }

  protected skip(m: MatchState): void {
    this.skipped.update((s) => new Set(s).add(m.id));
  }

  protected nextRole = nextSignRole;

  protected signedCount(m: MatchState): number {
    return (['home', 'away'] as const).filter((r) => m.signatures[r] === 'valid').length + (m.signatures.referee === 'valid' || m.signatures.referee2 === 'valid' ? 1 : 0);
  }

  protected roleLabel(m: MatchState, role: SignRole): string {
    if (role === 'referee' || role === 'referee2') return role === 'referee' ? 'Arbitre' : 'Arbitre 2';
    return `Capitaine ${this.name(role === 'home' ? m.homeId : m.awayId)}`;
  }

  protected name(id: string | undefined): string {
    return this.svc.teamName()(id);
  }

  protected time(m: MatchState): string {
    return formatTime(m.startMinutes);
  }

  protected referees(m: MatchState): string {
    return m.refereeIds.length ? m.refereeIds.map((id) => this.name(id)).join(' ou ') : 'à définir';
  }
}
