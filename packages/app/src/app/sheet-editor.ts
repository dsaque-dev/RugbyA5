import { ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { AccountService, TEAM_CATEGORIES } from './account.service';
import {
  cleanSheet, emptyCoach, emptyPlayer, emptyReferee, emptySheet, MAX_PLAYERS, REFEREES, SHEET_STATUS, sexFromLicence, sheetWarnings,
  type SheetCoach, type SheetData, type SheetPlayer, type SheetReferee,
} from './match-sheet';
import { isOnSheet, newRosterEntries, pickReferee, togglePlayer, type RosterEntry } from './roster';
import { SignaturePad } from './signature-pad';
import { SignatureView } from './signature-view';
import { contentHash, type Signature, type SheetSignature } from './signature';
import { tournamentTitle } from './tournament-label';
import { frDate } from './season-calendar';

/** Feuille de match d'une équipe, sur le modèle de la ligue : équipe, joueurs, arbitres, entraîneur. */
@Component({
  selector: 'app-sheet-editor',
  imports: [SignaturePad, SignatureView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="sheet-print">
      @if (message()) { <p class="banner no-print">{{ message() }}</p> }
      <p class="sheet-title">CHAMPIONNAT D'ÎLE DE FRANCE À 5 {{ season() }}<br />FEUILLE DE MATCH {{ title() }}{{ date() ? ' : ' + date() : '' }}</p>
      <p class="muted no-print">
        Feuille {{ statusLabel() }}{{ sheet()?.verified_at ? ' le ' + fr(sheet()!.verified_at!.slice(0, 10)) : '' }}.
        @if (locked()) { Elle est vérifiée par le club organisateur : plus modifiable. }
      </p>
      <table class="calendar clubs sheet-team">
        <tbody>
          <tr><th>Nom de l'équipe</th><td>{{ team()?.name }}</td></tr>
          <tr><th>Nom du club support</th><td>{{ team()?.club?.name }}</td></tr>
          <tr><th>Catégorie de l'équipe</th><td>{{ categoryLabel() }}</td></tr>
        </tbody>
      </table>

      <h4>Joueurs et joueuses <small class="muted">({{ max }} joueurs maximum, capitaine compris · 2 mineurs maximum)</small></h4>
      @if (!locked() && !canVerify()) {
        <div class="roster no-print">
          @if (players().length > 0) {
            <strong>Effectif de l'équipe</strong> <span class="muted">Coche les joueurs présents ce jour-là.</span>
            <ul class="roster-list">
              @for (e of players(); track e.id) {
                <li>
                  <label>
                    <input type="checkbox" [checked]="onSheet(e)" (change)="tick(e)" />
                    {{ e.first_name }} {{ e.last_name }} <span class="muted">{{ e.licence }}</span>
                  </label>
                  <button type="button" class="link danger" (click)="forget(e)">Retirer de l'effectif</button>
                </li>
              }
            </ul>
          } @else {
            <span class="muted">L'effectif de l'équipe est vide : saisis les joueurs ci-dessous puis garde-les dans l'effectif pour ne plus les ressaisir.</span>
          }
          @if (newPeople() > 0) {
            <button type="button" (click)="remember()">Garder dans l'effectif ({{ newPeople() }} nouvelle(s) personne(s) de cette feuille)</button>
          }
        </div>
      }
      <table class="calendar clubs sheet-players">
        <thead><tr><th>#</th><th>Nom</th><th>Prénom</th><th>Licence ou PASS RUGBY1</th><th>Mineur(e)</th><th>Cap.</th><th class="no-print"></th></tr></thead>
        <tbody>
          @for (p of data().players; track $index) {
            <tr>
              <td class="n">{{ $index + 1 }}</td>
              <td data-label="Nom"><input [value]="p.last_name" [disabled]="locked()" (input)="editPlayer($index, 'last_name', val($event))" aria-label="Nom" /></td>
              <td data-label="Prénom"><input [value]="p.first_name" [disabled]="locked()" (input)="editPlayer($index, 'first_name', val($event))" aria-label="Prénom" /></td>
              <td data-label="Licence ou PASS RUGBY1" data-wide><input [value]="p.licence" inputmode="numeric" [disabled]="locked()" (input)="editPlayer($index, 'licence', val($event))" aria-label="Licence" />
                <span class="muted">{{ sex(p.licence) }}</span></td>
              <td data-label="Mineur(e)"><input type="checkbox" [checked]="!!p.minor" [disabled]="locked()" (change)="editPlayer($index, 'minor', check($event))" aria-label="Mineur" /></td>
              <td data-label="Capitaine"><input type="radio" name="captain" [checked]="!!p.captain" [disabled]="locked()" (change)="setCaptain($index)" aria-label="Capitaine" /></td>
              <td class="actions no-print">@if (!locked()) { <button type="button" class="link danger" (click)="removePlayer($index)">Retirer</button> }</td>
            </tr>
          }
        </tbody>
      </table>
      @if (!locked()) { <button type="button" class="no-print" [disabled]="data().players.length >= max" (click)="addPlayer()">Ajouter un joueur</button> }
      <p class="muted">{{ count() }} joueur(s)</p>

      <h4>Arbitres <small class="muted">(2 arbitres obligatoires)</small></h4>
      @if (!locked() && !canVerify() && referees().length > 0) {
        <p class="no-print"><label>Choisir dans l'effectif
          <select (change)="chooseReferee($event)" aria-label="Choisir un arbitre dans l'effectif">
            <option value="">—</option>
            @for (e of referees(); track e.id) { <option [value]="e.id">{{ e.first_name }} {{ e.last_name }}</option> }
          </select></label></p>
      }
      <table class="calendar clubs sheet-players">
        <thead><tr><th>#</th><th>Nom</th><th>Prénom</th><th>Licence ou PASS RUGBY1</th><th>Formé(e)</th></tr></thead>
        <tbody>
          @for (r of data().referees; track $index) {
            <tr>
              <td class="n">{{ $index + 1 }}</td>
              <td data-label="Nom"><input [value]="r.last_name" [disabled]="locked()" (input)="editReferee($index, 'last_name', val($event))" aria-label="Nom de l'arbitre" /></td>
              <td data-label="Prénom"><input [value]="r.first_name" [disabled]="locked()" (input)="editReferee($index, 'first_name', val($event))" aria-label="Prénom de l'arbitre" /></td>
              <td data-label="Licence ou PASS RUGBY1" data-wide><input [value]="r.licence" inputmode="numeric" [disabled]="locked()" (input)="editReferee($index, 'licence', val($event))" aria-label="Licence de l'arbitre" /></td>
              <td data-label="Formé(e)"><input type="checkbox" [checked]="!!r.trained" [disabled]="locked()" (change)="editReferee($index, 'trained', check($event))" aria-label="Formé" /></td>
            </tr>
          }
        </tbody>
      </table>

      <h4>Entraîneur <small class="muted">(présent avec l'équipe le jour du tournoi)</small></h4>
      @if (!locked() && !canVerify() && coaches().length > 0) {
        <p class="no-print"><label>Choisir dans l'effectif
          <select (change)="chooseCoach($event)" aria-label="Choisir l'entraîneur dans l'effectif">
            <option value="">—</option>
            @for (e of coaches(); track e.id) { <option [value]="e.id">{{ e.first_name }} {{ e.last_name }}</option> }
          </select></label></p>
      }
      <table class="calendar clubs sheet-players">
        <thead><tr><th>Nom</th><th>Prénom</th><th>Licence ou PASS RUGBY1</th><th>Diplômé(e)</th></tr></thead>
        <tbody>
          <tr>
            <td data-label="Nom"><input [value]="data().coach.last_name" [disabled]="locked()" (input)="editCoach('last_name', val($event))" aria-label="Nom de l'entraîneur" /></td>
            <td data-label="Prénom"><input [value]="data().coach.first_name" [disabled]="locked()" (input)="editCoach('first_name', val($event))" aria-label="Prénom de l'entraîneur" /></td>
            <td data-label="Licence ou PASS RUGBY1" data-wide><input [value]="data().coach.licence" inputmode="numeric" [disabled]="locked()" (input)="editCoach('licence', val($event))" aria-label="Licence de l'entraîneur" /></td>
            <td data-label="Diplôme" data-wide>
              <select [disabled]="locked()" (change)="editCoach('qualification', val($event))" aria-label="Diplôme">
                <option value="" [selected]="!data().coach.qualification">—</option>
                <option value="D" [selected]="data().coach.qualification === 'D'">Diplômé (D)</option>
                <option value="ECF" [selected]="data().coach.qualification === 'ECF'">En cours (ECF)</option>
              </select>
            </td>
          </tr>
        </tbody>
      </table>

      <div class="sheet-signature">
        <strong>Signature du responsable de l'équipe :</strong>
        @if (signed(); as sg) {
          <app-signature-view [signature]="sg" label="Signature du responsable" />
          <span class="muted">Signée le {{ fr(sg.signed_at.slice(0, 10)) }}</span>
          @if (signatureState() === 'outdated') { <span class="warn">Signature caduque : la feuille a été modifiée après la signature (à signer de nouveau).</span> }
        } @else {
          <span class="muted">Pas encore signée.</span>
        }
        @if (canSign() && !signing()) {
          <button type="button" class="no-print" (click)="signing.set(true)">{{ signed() ? 'Signer de nouveau' : 'Signer la feuille' }}</button>
        }
      </div>
      @if (signing()) {
        <div class="no-print"><app-signature-pad label="Signature du responsable de l'équipe" (signed)="sign($event)" (cancelled)="cancelSigning()" /></div>
      }

      <p class="muted sheet-notes">
        1) La photocopie de la licence est autorisée. La licence doit comporter une photo et être signée ; elle sera contrôlée sur place par le club organisateur.
        Les Pass Rugby ne peuvent être souscrits que jusqu'au 30 octobre ; au-delà, un seul Pass Rugby par feuille de match est autorisé, uniquement pour les joueurs et joueuses.
        2) IMPORTANT : 1 entraîneur et 2 arbitres doivent être mentionnés par feuille de match.
      </p>
    </div>

    @if (canVerify() && signatureState() !== 'valid') { <p class="warn no-print">La feuille n'est pas signée par le responsable de l'équipe (ou a changé depuis la signature).</p> }
    @for (w of warnings(); track w) { <p class="warn no-print">{{ w }}</p> }
    <div class="no-print">
      @if (!locked()) {
        <button type="button" (click)="save('keep')">Enregistrer</button>
        @if (!canVerify() && sheet()?.status !== 'submitted') {
          @if (signatureState() === 'valid') {
            <button type="button" class="primary" (click)="save('submitted')">Envoyer au club organisateur</button>
          } @else if (canSign()) {
            <button type="button" class="primary" (click)="signAndSend()">Signer et envoyer au club organisateur</button>
          } @else {
            <span class="muted">Seul le responsable de l'équipe signe et envoie la feuille.</span>
          }
        }
      }
      @if (canVerify() && sheet(); as s) {
        @if (s.status === 'verified') {
          <button type="button" (click)="setStatus('submitted')">Rouvrir la feuille</button>
        } @else {
          <button type="button" class="primary" (click)="setStatus('verified')">Marquer comme vérifiée</button>
        }
      }
      <button type="button" class="link" (click)="print()">Imprimer</button>
    </div>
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

  protected readonly max = MAX_PLAYERS;
  protected readonly message = signal('');
  protected readonly team = computed(() => this.acc.teams().find((t) => t.id === this.teamId()));
  protected readonly tournament = computed(() => this.acc.tournaments().find((t) => t.id === this.tournamentId()));
  protected readonly title = computed(() => (this.tournament() ? tournamentTitle(this.tournament()!) : ''));
  protected readonly fr = frDate;
  protected readonly date = computed(() => (this.tournament() ? frDate(this.tournament()!.date) : ''));
  protected readonly categoryLabel = computed(() => TEAM_CATEGORIES[this.category()] ?? this.category());
  /** Saison : de septembre à décembre, l'année en cours et la suivante ; de janvier à août, la précédente et l'année en cours. */
  protected readonly season = computed(() => {
    const d = this.tournament()?.date;
    if (!d) return '';
    const y = Number(d.slice(0, 4));
    const start = Number(d.slice(5, 7)) >= 9 ? y : y - 1;
    return `${start}/${start + 1}`;
  });

  protected readonly sheet = computed(() => this.acc.sheets().find((s) => s.tournament_id === this.tournamentId() && s.team_id === this.teamId()));
  protected readonly data = linkedSignal<SheetData>(() => {
    const s = this.sheet();
    if (!s) return emptySheet();
    const referees = s.referees.map((r) => ({ ...r }));
    while (referees.length < REFEREES) referees.push(emptyReferee());
    return { players: s.players.length > 0 ? s.players.map((p) => ({ ...p })) : [emptyPlayer()], referees, coach: { ...emptyCoach(), ...s.coach } };
  });
  protected readonly signing = signal(false);
  /** Signature demandée par « Signer et envoyer » : la feuille part dès que la signature est validée. */
  private readonly sendAfterSign = signal(false);
  protected readonly signed = computed<SheetSignature | null>(() => this.sheet()?.signature ?? null);
  /** Le responsable signe sa feuille tant qu'elle n'est pas vérifiée ; l'organisateur ne signe pas à sa place. */
  protected readonly canSign = computed(() => !this.canVerify() && !this.locked());
  /** none : jamais signée ; valid : la signature porte sur le contenu affiché ; outdated : la feuille a changé depuis. */
  protected readonly signatureState = computed<'none' | 'valid' | 'outdated'>(() => {
    const sg = this.signed();
    return !sg ? 'none' : sg.content_hash === contentHash(cleanSheet(this.data())) ? 'valid' : 'outdated';
  });
  protected readonly locked = computed(() => this.sheet()?.status === 'verified' && !this.canVerify());
  protected readonly warnings = computed(() => sheetWarnings(this.category(), this.data(), this.tournament()?.date));
  protected readonly count = computed(() => this.data().players.filter((p) => p.last_name.trim() || p.first_name.trim() || p.licence.trim()).length);
  protected readonly statusLabel = computed(() => (this.sheet() ? (SHEET_STATUS[this.sheet()!.status] ?? '').toLowerCase() : 'non commencée'));

  private readonly teamRoster = computed(() => this.acc.roster().filter((e) => e.team_id === this.teamId()));
  protected readonly players = computed(() => this.teamRoster().filter((e) => e.kind === 'player'));
  protected readonly referees = computed(() => this.teamRoster().filter((e) => e.kind === 'referee'));
  protected readonly coaches = computed(() => this.teamRoster().filter((e) => e.kind === 'coach'));
  /** Personnes saisies sur la feuille que l'effectif ne connaît pas encore. */
  protected readonly newPeople = computed(() => newRosterEntries(this.teamRoster(), this.data()).length);

  protected onSheet(e: RosterEntry): boolean {
    return isOnSheet(this.data().players, e);
  }

  protected tick(e: RosterEntry): void {
    const before = this.data().players;
    const after = togglePlayer(before, e);
    if (!this.onSheet(e) && after.length === before.length && after.filter((p) => p.last_name || p.first_name || p.licence).length === before.filter((p) => p.last_name || p.first_name || p.licence).length) {
      this.message.set(`${this.max} joueurs au maximum sur la feuille.`);
    }
    this.data.update((d) => ({ ...d, players: after }));
  }

  protected chooseReferee(ev: Event): void {
    const e = this.referees().find((r) => r.id === this.val(ev));
    if (e) this.data.update((d) => ({ ...d, referees: pickReferee(d.referees, e) }));
    (ev.target as HTMLSelectElement).value = '';
  }

  protected chooseCoach(ev: Event): void {
    const e = this.coaches().find((c) => c.id === this.val(ev));
    if (e) this.data.update((d) => ({ ...d, coach: { last_name: e.last_name, first_name: e.first_name, licence: e.licence, qualification: e.qualification } }));
    (ev.target as HTMLSelectElement).value = '';
  }

  protected async remember(): Promise<void> {
    this.message.set((await this.acc.saveToRoster(this.teamId(), this.data())) ?? 'Effectif mis à jour.');
  }

  protected async forget(e: RosterEntry): Promise<void> {
    this.message.set((await this.acc.removeFromRoster(e.id)) ?? `${e.first_name} ${e.last_name} retiré(e) de l'effectif.`);
  }

  protected val(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }

  protected check(e: Event): boolean {
    return (e.target as HTMLInputElement).checked;
  }

  protected sex(licence: string): string {
    const s = sexFromLicence(licence);
    return s === 'F' ? 'Femme' : s === 'M' ? 'Homme' : '';
  }

  protected editPlayer(i: number, field: keyof SheetPlayer, value: string | boolean): void {
    this.data.update((d) => ({ ...d, players: d.players.map((p, k) => (k === i ? { ...p, [field]: value } : p)) }));
  }

  protected setCaptain(i: number): void {
    this.data.update((d) => ({ ...d, players: d.players.map((p, k) => ({ ...p, captain: k === i })) }));
  }

  protected addPlayer(): void {
    this.data.update((d) => ({ ...d, players: [...d.players, emptyPlayer()] }));
  }

  protected removePlayer(i: number): void {
    this.data.update((d) => ({ ...d, players: d.players.length > 1 ? d.players.filter((_, k) => k !== i) : [emptyPlayer()] }));
  }

  protected editReferee(i: number, field: keyof SheetReferee, value: string | boolean): void {
    this.data.update((d) => ({ ...d, referees: d.referees.map((r, k) => (k === i ? { ...r, [field]: value } : r)) }));
  }

  protected editCoach(field: keyof SheetCoach, value: string): void {
    this.data.update((d) => ({ ...d, coach: { ...d.coach, [field]: value } }));
  }

  /** Enregistre la feuille telle qu'elle est affichée, avec la signature. */
  protected async sign(sig: Signature): Promise<void> {
    const signature: SheetSignature = { ...sig, signed_at: new Date().toISOString(), content_hash: contentHash(cleanSheet(this.data())) };
    const send = this.sendAfterSign();
    const err = await this.acc.saveSheet(this.tournamentId(), this.teamId(), this.data(), send ? 'submitted' : (this.sheet()?.status ?? 'draft'), signature);
    this.message.set(err ?? (send ? 'Feuille signée et envoyée au club organisateur.' : 'Feuille signée.'));
    if (!err) {
      this.signing.set(false);
      this.sendAfterSign.set(false);
    }
  }

  protected signAndSend(): void {
    this.sendAfterSign.set(true);
    this.signing.set(true);
  }

  protected cancelSigning(): void {
    this.signing.set(false);
    this.sendAfterSign.set(false);
  }

  protected print(): void {
    window.print();
  }

  protected async save(target: 'keep' | 'submitted'): Promise<void> {
    const status = target === 'submitted' ? 'submitted' : (this.sheet()?.status ?? 'draft');
    const err = await this.acc.saveSheet(this.tournamentId(), this.teamId(), this.data(), status);
    this.message.set(err ?? (target === 'submitted' ? 'Feuille envoyée au club organisateur.' : 'Feuille enregistrée.'));
  }

  /** Vérifie ou rouvre la feuille, en enregistrant ce qui est affiché. */
  protected async setStatus(status: 'submitted' | 'verified'): Promise<void> {
    const err = await this.acc.saveSheet(this.tournamentId(), this.teamId(), this.data(), status);
    this.message.set(err ?? (status === 'verified' ? 'Feuille vérifiée.' : 'Feuille rouverte.'));
  }
}
