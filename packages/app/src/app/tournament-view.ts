import { AccountService } from './account.service';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { placementPlaces, type Side } from '@rugby-a5/rules';
import { finalRanking, type MatchState, type SignRole } from '@rugby-a5/tournament';
import { TEAM_CATEGORIES } from './account.service';
import { formatTime } from './formats';
import { syncIndicator } from './sync-indicator';
import { frDate } from './season-calendar';
import { SignaturePad } from './signature-pad';
import { SignatureView } from './signature-view';
import { missingSignatures, type Signature } from './signature';
import { FieldMode } from './field-mode';
import { ProgrammeSheet } from './programme-sheet';
import { TournamentClosure } from './tournament-closure';
import { RegionalUpdate } from './regional-update';
import { TournamentService } from './tournament.service';

const STATUS_LABEL: Record<MatchState['status'], string> = {
  waiting: 'En attente',
  ready: 'À jouer',
  needs_sudden_death: 'Mort subite',
  played: 'Joué',
};

/** Première lettre en minuscule, le reste intact (« Capitaine Les Tuches » → « capitaine Les Tuches »). */
export function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

@Component({
  selector: 'app-tournament-view',
  imports: [FieldMode, ProgrammeSheet, RegionalUpdate, SignaturePad, SignatureView, TournamentClosure],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (svc.current(); as t) {
      <section>
        <h2>{{ t.name }} <small>{{ fr(t.date) }}</small></h2>
        @if (t.category) { <p class="muted">{{ categoryLabel(t.category) }}</p> }
        @if (svc.readOnly()) {
          <p class="muted">Lecture seule · mise à jour automatique toutes les 30 secondes.
            <button type="button" class="link" (click)="svc.reloadPublic()">Actualiser</button></p>
          @if (t.dbTournamentId && acc.canEnter(t.dbTournamentId)) {
            <p><button type="button" class="primary" (click)="enter(t.dbTournamentId)">Saisir les scores sur cet appareil</button></p>
          }
        } @else if (frozen()) {
          <p class="warn" role="status">Résultats validés : le tournoi est figé. Pour corriger un score, l'administrateur doit le rouvrir.</p>
        } @else if (t.dbTournamentId) {
          <p class="sync" [class.ok]="indicator().tone === 'ok'" [class.alert]="indicator().tone === 'alert'" role="status">{{ indicator().text }}</p>
        }
        <nav class="tabs">
          <button type="button" [class.active]="tab() === 'programme'" (click)="tab.set('programme')">Programme</button>
          <button type="button" [class.active]="tab() === 'matchs'" (click)="tab.set('matchs')">Matchs</button>
          @if (editable()) { <button type="button" [class.active]="tab() === 'terrain'" (click)="tab.set('terrain')">Terrain</button> }
          <button type="button" [class.active]="tab() === 'classements'" (click)="tab.set('classements')">Classements</button>
        </nav>

        @for (w of svc.state()?.warnings ?? []; track w) { <p class="warn">{{ w }}</p> }

        @if (tab() === 'programme') {
          <app-programme-sheet />
        } @else if (tab() === 'terrain' && editable()) {
          <app-field-mode />
        } @else if (tab() === 'matchs') {
          @for (slot of slots(); track slot.slot) {
            <h3>{{ time(slot.matches[0]!) }} · créneau {{ slot.slot + 1 }}</h3>
            @for (m of slot.matches; track m.id) {
              <article class="match" [class.played]="m.status === 'played'">
                <div class="head">
                  <span>{{ m.id }} · T{{ m.field }} · {{ m.stage === 'pool' ? 'Poule' : 'Classement' }}</span>
                  <span class="status" [class]="'status ' + m.status">{{ m.status === 'played' ? '✓ ' : '' }}{{ label(m) }}</span>
                </div>
                @if (placeLabel(m); as pl) { <div class="place">{{ pl }}</div> }
                <div class="teams">
                  <span>{{ svc.teamName()(m.homeId) }}</span>
                  <span class="vs" [class.final]="m.homeScore !== undefined">{{ m.homeScore ?? '' }}{{ m.homeScore !== undefined ? ' - ' : 'contre' }}{{ m.awayScore ?? '' }}</span>
                  <span>{{ svc.teamName()(m.awayId) }}</span>
                </div>
                <div class="muted">Arbitre : {{ referees(m) }}</div>

                @if (m.homeId && m.awayId) {
                  @if (m.status === 'needs_sudden_death' && editable()) {
                    <p class="warn">Égalité{{ m.result ? ' (' + m.result.home.score + ' - ' + m.result.away.score + ' avec bonus)' : '' }} : mort subite. Qui marque ?</p>
                    <button type="button" (click)="svc.suddenDeath(m.id, 'home')">{{ svc.teamName()(m.homeId) }}</button>
                    <button type="button" (click)="svc.suddenDeath(m.id, 'away')">{{ svc.teamName()(m.awayId) }}</button>
                  }
                  @if (m.status !== 'waiting' && editable()) {
                    <div class="entry">
                      <input type="number" min="0" inputmode="numeric" #h [value]="m.homeScore ?? ''" aria-label="Essais équipe 1" />
                      <input type="number" min="0" inputmode="numeric" #a [value]="m.awayScore ?? ''" aria-label="Essais équipe 2" />
                      <button type="button" [class.primary]="m.status !== 'played'" [class.edit]="m.status === 'played'" (click)="save(m, h.value, a.value)">{{ m.status === 'played' ? 'Modifier le score' : 'Valider le score' }}</button>
                      @if (m.homeScore !== undefined) { <button type="button" class="link" (click)="svc.clearScore(m.id)">Effacer</button> }
                    </div>
                    @if (m.result && m.result.home.handicap + m.result.away.handicap > 0) {
                      <p class="muted">Avec la grille : {{ m.result.home.score }} - {{ m.result.away.score }}</p>
                    }
                    @if (m.homeScore !== undefined && !m.forfeit) {
                      <div class="signatures">
                        <strong>Signatures</strong>
                        <div class="sign-grid">
                          @for (r of signRoles; track r) {
                            <div class="sign-slot" role="button" tabindex="0" [attr.aria-label]="(svc.signatureOf(m.id, r) ? 'Refaire la signature : ' : 'Signer : ') + signLabel(m, r)" [class.active]="signing()?.matchId === m.id && signing()?.role === r" (click)="startSign(m.id, r)" (keydown.enter)="startSign(m.id, r)" [class.done]="m.signatures[r] === 'valid'" [class.stale]="m.signatures[r] === 'outdated'">
                              <span class="sign-who">{{ signLabel(m, r) }}{{ r === 'referee2' ? ' (facultatif)' : '' }}</span>
                              @if (svc.signatureOf(m.id, r); as sg) {
                                <app-signature-view [signature]="sg.signature" [label]="signLabel(m, r)" />
                                @if (m.signatures[r] === 'valid') { <span class="sign-state ok">✓ signée</span> } @else { <span class="sign-state warn">Score modifié : à signer de nouveau</span> }
                              } @else {
                                <span class="sign-empty">Toucher ici pour signer</span>
                              }
                              @if (svc.signatureOf(m.id, r) && (signing()?.matchId !== m.id || signing()?.role !== r)) {
                                <span class="sign-hint">Toucher pour refaire</span>
                              }
                            </div>
                          }
                        </div>
                        @if (signing()?.matchId === m.id) {
                          <app-signature-pad [label]="signLabel(m, signing()!.role)" (signed)="saveSignature(m.id, signing()!.role, $event)" (cancelled)="signing.set(null)" />
                        }
                        @if (missing(m); as miss) { <p class="warn">Il manque : {{ miss }}.</p> } @else { <p class="sign-state ok">✓ Match signé</p> }
                        @if (signMessage()) { <p class="warn">{{ signMessage() }}</p> }
                      </div>
                    }
                    <div class="forfeit">
                      @if (m.forfeit) {
                        <span>Forfait : {{ svc.teamName()(m.forfeit === 'home' ? m.homeId : m.awayId) }}</span>
                        <button type="button" class="link" (click)="svc.clearForfeit(m.id)">Annuler le forfait</button>
                      } @else {
                        <button type="button" class="link" (click)="svc.declareForfeit(m.id, 'home')">Forfait {{ svc.teamName()(m.homeId) }}</button>
                        <button type="button" class="link" (click)="svc.declareForfeit(m.id, 'away')">Forfait {{ svc.teamName()(m.awayId) }}</button>
                      }
                    </div>
                  }
                  @if (m.forfeit && svc.readOnly()) { <p class="warn">Forfait : {{ svc.teamName()(m.forfeit === 'home' ? m.homeId : m.awayId) }}</p> }
                  @if (signedSummary(m); as sm) { <p class="muted">{{ sm }}</p> }
                @if (m.sharedPlace) { <p class="muted">Égalité : même place pour les deux équipes.</p> }
                }
              </article>
            }
          }
        } @else {
          @if (!svc.readOnly()) { <app-tournament-closure /> <app-regional-update /> }
          <h3>Classement final</h3>
          <table>
            <thead><tr><th>Place</th><th>Équipe</th></tr></thead>
            <tbody>
              @for (r of ranking(); track r.place) {
                <tr [class.pending]="!r.teamId">
                  <td>{{ r.place }}{{ r.sharedWith ? ' (ex aequo)' : '' }}</td>
                  <td>
                    {{ r.teamId ? svc.teamName()(r.teamId) : 'à déterminer' }}
                    @if (r.sharedWith) { · {{ svc.teamName()(r.sharedWith) }} }
                  </td>
                </tr>
              }
            </tbody>
          </table>
          @for (p of svc.state()?.pools ?? []; track p.id) {
            <h3>Poule {{ p.id }} {{ p.complete ? '(terminée)' : '' }}</h3>
            <table>
              <thead><tr><th>#</th><th>Équipe</th><th>J</th><th>Pts</th><th>Diff</th><th>Essais</th></tr></thead>
              <tbody>
                @for (r of p.standings; track r.teamId) {
                  <tr>
                    <td>{{ r.rank }}{{ r.tied && p.complete ? '*' : '' }}</td>
                    <td>{{ svc.teamName()(r.teamId) }}</td>
                    <td>{{ r.played }}</td>
                    <td>{{ r.points }}</td>
                    <td>{{ r.triesDiff }}</td>
                    <td>{{ r.triesFor }}</td>
                  </tr>
                }
              </tbody>
            </table>
          }
          <p class="muted">* égalité parfaite en fin de poule : règle de la ligue à appliquer à la main.</p>
        }
      </section>
    }
  `,
})
export class TournamentView {
  protected readonly fr = frDate;
  protected categoryLabel(code: string): string {
    return TEAM_CATEGORIES[code] ?? code;
  }

  protected readonly svc = inject(TournamentService);
  protected readonly acc = inject(AccountService);

  /** Résultats validés : le tournoi est figé pour tous sauf l'administrateur (le serveur refuse aussi les nouveaux scores). */
  protected readonly frozen = computed(() => {
    const id = this.svc.current()?.dbTournamentId;
    const t = id ? this.acc.tournaments().find((x) => x.id === id) : undefined;
    return !!t?.results_validated_at && !this.acc.isAdmin();
  });
  /** Saisie possible : tournoi ouvert en saisie et non figé. */
  protected readonly editable = computed(() => !this.svc.readOnly() && !this.frozen());

  protected startSign(matchId: string, role: SignRole): void {
    if (this.editable()) this.signing.set({ matchId, role });
  }
  protected readonly signRoles: SignRole[] = ['home', 'away', 'referee', 'referee2'];
  protected readonly signing = signal<{ matchId: string; role: SignRole } | null>(null);
  protected readonly signMessage = signal('');

  protected signLabel(m: MatchState, role: SignRole): string {
    if (role === 'referee' || role === 'referee2') return role === 'referee' ? 'Arbitre 1' : 'Arbitre 2';
    return `Capitaine ${this.svc.teamName()(role === 'home' ? m.homeId : m.awayId)}`;
  }

  /** « Signé : capitaine A, arbitre » : visible de tous (repère du journal, sans le tracé). */
  protected signedSummary(m: MatchState): string {
    if (m.forfeit) return 'Forfait : aucune signature requise.';
    const done = this.signRoles.filter((r) => m.signatures[r] === 'valid').map((r) => lowerFirst(this.signLabel(m, r)));
    if (done.length === 0) return '';
    return missingSignatures(m.signatures).length === 0 ? `Match signé : ${done.join(', ')}.` : `Signatures en cours : ${done.join(', ')}.`;
  }

  /** Ce qui manque pour que le match soit signé (vide : signé). Deux arbitres au choix, un seul suffit. */
  protected missing(m: MatchState): string {
    return missingSignatures(m.signatures)
      .map((r) => (r === 'referee' ? 'un arbitre' : `capitaine ${this.svc.teamName()(r === 'home' ? m.homeId : m.awayId)}`))
      .join(', ');
  }

  protected async enter(dbId: string): Promise<void> {
    if (!(await this.svc.openForEntry(dbId))) this.signMessage.set("Le programme de ce tournoi n'est pas encore publié.");
  }

  protected async saveSignature(matchId: string, role: SignRole, signature: Signature): Promise<void> {
    const err = await this.svc.sign(matchId, role, signature);
    this.signMessage.set(err ?? '');
    if (!err) this.signing.set(null);
  }

  constructor() {
    // Tournoi publié consulté sans compte : le journal est rechargé régulièrement.
    const timer = setInterval(() => void this.svc.reloadPublic(), 30_000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  protected readonly indicator = computed(() => syncIndicator(this.svc.syncStatus(), this.svc.pending()));
  protected readonly tab = signal<'programme' | 'matchs' | 'terrain' | 'classements'>('programme');

  protected readonly slots = computed(() => {
    const by = new Map<number, MatchState[]>();
    for (const m of this.svc.state()?.matches ?? []) by.set(m.slot, [...(by.get(m.slot) ?? []), m]);
    return [...by.entries()].sort((a, b) => a[0] - b[0]).map(([slot, matches]) => ({ slot, matches }));
  });

  private readonly places = computed(() => {
    const s = this.svc.setup();
    return s ? placementPlaces(s.program) : new Map();
  });

  protected readonly ranking = computed(() => {
    const s = this.svc.setup();
    const st = this.svc.state();
    return s && st ? finalRanking(s, st) : [];
  });

  /** Places en jeu sur un match de classement : « Finale », « Places 3-4 », « Demi-finale · places 9 à 12 ». */
  protected placeLabel(m: MatchState): string {
    const p = this.places().get(m.id);
    if (!p) return '';
    if (!p.decidesPlaces) return `Demi-finale · places ${p.lo} à ${p.hi}`;
    return p.lo === 1 ? 'Finale · places 1-2' : `Places ${p.lo}-${p.hi}`;
  }

  protected time(m: MatchState): string {
    return formatTime(m.startMinutes);
  }

  protected label(m: MatchState): string {
    return STATUS_LABEL[m.status];
  }

  protected referees(m: MatchState): string {
    return m.refereeIds.length ? m.refereeIds.map((id) => this.svc.teamName()(id)).join(' ou ') : 'à définir';
  }

  protected save(m: MatchState, home: string, away: string): void {
    if (home === '' || away === '') return;
    void this.svc.enterScore(m.id, Number(home), Number(away));
  }
}

export type { Side };
