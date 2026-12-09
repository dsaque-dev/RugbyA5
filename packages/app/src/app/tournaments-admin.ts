import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { AccountService, registrationOpen, type TournamentRow } from './account.service';
import { FORMATS } from './formats';
import { currentSeason } from './hosting';
import { fittingSize, proposeSelection } from './selection';
import { frDate } from './season-calendar';
import { fromLocalInput, registrationWindow, searchMatches, toLocalInput, tournamentTitle, tournamentWhen } from './tournament-label';
import { ConfirmService } from './confirm';

/** Administrateur : tournois attribués, période d'inscription et publication. */
@Component({
  selector: 'app-tournaments-admin',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (message()) { <p class="banner">{{ message() }}</p> }
    <label>Saison
      <select (change)="seasonId.set(val($event))" aria-label="Saison">
        @for (s of acc.seasons(); track s.id) { <option [value]="s.id" [selected]="s.id === seasonFilter()">{{ s.label }}</option> }
        <option value="all" [selected]="seasonFilter() === 'all'">Toutes les saisons</option>
      </select>
    </label>
    <label>Rechercher <input [value]="search()" (input)="search.set(val($event))" placeholder="D5, féria, club…" /></label>
    <p class="muted">{{ shown().length }} tournoi(s)</p>
    <div class="batch">
      <strong>Ouvrir les inscriptions en lot</strong>
      <span class="muted">Coche des tournois (ou « À ouvrir » pour ceux qui ont un club et pas encore d'inscriptions). Ouverture tout de suite, clôture à 23 h 59, publication immédiate.</span>
      <label class="inline">Clôture <input type="number" min="0" max="60" [value]="daysBefore()" (input)="daysBefore.set(+val($event))" style="width:4rem" /> jours avant le tournoi</label>
      <button type="button" class="link" (click)="selectToOpen()">À ouvrir</button>
      <button type="button" class="link" (click)="clearPick()">Tout décocher</button>
      <button type="button" class="primary" [disabled]="picked().size === 0" (click)="openBatch()">Ouvrir les inscriptions ({{ picked().size }})</button>
    </div>
    <table class="calendar clubs">
      <thead><tr><th>Tournoi</th><th>Inscriptions</th><th></th></tr></thead>
      <tbody>
        @for (t of shown(); track t.id) {
          @if (editing() === t.id) {
            <tr>
              <td>{{ title(t) }}<br /><span class="muted">{{ when(t) }}{{ t.clubs ? ' · ' + t.clubs.name : '' }}</span></td>
              <td>
                <label>Ouverture <input type="datetime-local" [value]="opens()" (input)="opens.set(val($event))" /></label>
                <label>Clôture <input type="datetime-local" [value]="closes()" (input)="closes.set(val($event))" /></label>
                <label class="inline"><input type="checkbox" [checked]="published()" (change)="published.set(check($event))" /> Publié : visible par tous (inscriptions, programme, scores)</label>
              </td>
              <td class="actions">
                <button type="button" class="primary" [disabled]="!closes() && published()" (click)="save(t)">Enregistrer</button>
                <button type="button" class="link" (click)="editing.set(null)">Annuler</button>
              </td>
            </tr>
          } @else {
            <tr>
              <td><label class="inline"><input type="checkbox" [checked]="picked().has(t.id)" (change)="pick(t.id, check($event))" [attr.aria-label]="'Choisir ' + title(t)" /> {{ title(t) }}</label><br /><span class="muted">{{ when(t) }}{{ t.clubs ? ' · ' + t.clubs.name : ' · club à désigner' }}</span></td>
              <td>{{ state(t) }}<br /><span class="muted">{{ count(t.id) }} inscrite(s)</span></td>
              <td class="actions">
                <button type="button" class="link" (click)="edit(t)">Modifier</button>
                <button type="button" class="link" (click)="toggleRegs(t.id)">{{ detail() === t.id ? 'Masquer les inscriptions' : 'Gérer les inscriptions' }}</button>
              </td>
            </tr>
          }
        }
      </tbody>
    </table>
    @if (detailTournament(); as t) {
      <section class="regs card static">
        <h3>Inscriptions · {{ title(t) }}</h3>
        <p>{{ summary(t) }}</p>
                    @if (regs(t.id).length > 0) {
        <label>Équipes à retenir
          <select (change)="target.set(+val($event))">
            @for (n of sizes(t); track n) { <option [value]="n" [selected]="n === targetSize(t)">{{ n }} équipes</option> }
          </select>
        </label>
        <button type="button" class="primary" [disabled]="!targetSize(t)" (click)="select(t)">{{ selectLabel(t) }}</button>
        <table class="calendar clubs">
          <thead><tr><th>#</th><th>Équipe</th><th>Club</th><th>Inscrite le</th><th>Statut</th><th></th></tr></thead>
          <tbody>
            @for (r of allRegs(t.id); track r.id; let i = $index) {
              <tr [class.muted]="r.status === 'declined'">
                <td>{{ i + 1 }}</td>
                <td>{{ r.team }}</td>
                <td>{{ r.club }}</td>
                <td>{{ r.at }}</td>
                <td>{{ statusLabel(r.status) }}</td>
                <td class="actions">
                  @if (r.status === 'declined') {
                    <button type="button" class="link" (click)="setStatus(r.id, 'registered')">Rétablir</button>
                  } @else {
                    <button type="button" class="link" (click)="setStatus(r.id, 'accepted')">Retenir</button>
                    <button type="button" class="link" (click)="setStatus(r.id, 'waiting')">Attente</button>
                    <button type="button" class="link danger" (click)="setStatus(r.id, 'declined')">Refuser</button>
                  }
                </td>
              </tr>
            }
          </tbody>
        </table>
        <p class="muted">Quand les équipes retenues sont prêtes, prépare le programme depuis Tournois : elles sont déjà cochées.</p>
                    }
      </section>
    }
  `,
})
export class TournamentsAdmin {
  private readonly acc = inject(AccountService);
  private readonly dialog = inject(ConfirmService);
  protected readonly picked = signal<ReadonlySet<string>>(new Set());
  protected readonly daysBefore = signal(7);
  protected readonly title = tournamentTitle;
  protected readonly when = tournamentWhen;
  protected readonly search = signal('');
  protected readonly editing = signal<string | null>(null);
  protected readonly opens = signal('');
  protected readonly closes = signal('');
  protected readonly published = signal(false);
  protected readonly message = signal('');
  protected readonly detail = signal<string | null>(null);
  protected readonly detailTournament = computed(() => this.acc.tournaments().find((t) => t.id === this.detail()));
  protected readonly target = signal<number | null>(null);

  /** Saison choisie ; par défaut la saison en cours, sinon la plus récente (deux saisons donnent deux « D6 » identiques). */
  protected readonly seasonId = signal('');
  protected readonly seasonFilter = computed(() => {
    if (this.seasonId()) return this.seasonId();
    const seasons = this.acc.seasons();
    return (currentSeason(seasons, new Date().toISOString().slice(0, 10)) ?? seasons[0])?.id ?? 'all';
  });

  protected readonly shown = computed(() => {
    const q = this.search();
    const season = this.acc.seasons().find((s) => s.id === this.seasonFilter());
    return this.acc
      .tournaments()
      .filter((t) => !season || (t.date >= season.starts_on && t.date <= season.ends_on))
      .filter((t) => searchMatches(`${tournamentTitle(t)} ${t.clubs?.name ?? ''}`, q));
  });

  protected val(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }

  protected check(e: Event): boolean {
    return (e.target as HTMLInputElement).checked;
  }

  protected count(id: string): number {
    return this.acc.registrations().filter((r) => r.tournament_id === id).length;
  }

  protected state(t: TournamentRow): string {
    if (!t.published) return 'Non publié';
    if (!t.registration_closes_at) return 'Publié, sans période d\'inscription';
    if (registrationOpen(t)) return `Ouvertes jusqu'au ${frDate(t.registration_closes_at.slice(0, 10))}`;
    return new Date(t.registration_closes_at) < new Date() ? 'Clôturées' : `Ouvrent le ${frDate((t.registration_opens_at ?? '').slice(0, 10))}`;
  }

  protected clearPick(): void {
    this.picked.set(new Set());
  }

  protected pick(id: string, on: boolean): void {
    const next = new Set(this.picked());
    if (on) next.add(id);
    else next.delete(id);
    this.picked.set(next);
  }

  /** Coche les tournois affichés qui ont un club, pas d'inscriptions ouvertes ni de période encore à venir. */
  protected selectToOpen(): void {
    this.picked.set(new Set(this.shown().filter((t) => t.clubs && !t.registration_closes_at && t.date >= new Date().toISOString().slice(0, 10)).map((t) => t.id)));
  }

  protected async openBatch(): Promise<void> {
    const chosen = this.acc.tournaments().filter((t) => this.picked().has(t.id));
    const withClub = chosen.filter((t) => t.clubs);
    const windows = withClub.map((t) => ({ t, w: registrationWindow(t.date, this.daysBefore()) })).filter((x) => x.w.closes);
    const skipped = chosen.length - windows.length;
    if (windows.length === 0) {
      this.message.set(`Aucun tournoi à ouvrir : ${skipped} sans club ou déjà trop proches (la clôture serait passée).`);
      return;
    }
    if (!(await this.dialog.ask(`Ouvrir les inscriptions de ${windows.length} tournoi(s), clôture ${this.daysBefore()} jour(s) avant à 23 h 59, et les publier ?${skipped ? ` ${skipped} ignoré(s) (sans club, ou clôture déjà passée).` : ''}`, 'Ouvrir'))) return;
    let err: string | null = null;
    // Une clôture par date : on regroupe les tournois qui partagent la même.
    const groups = new Map<string, string[]>();
    for (const { t, w } of windows) groups.set(w.closes!, [...(groups.get(w.closes!) ?? []), t.id]);
    for (const [closes, ids] of groups) {
      err = await this.acc.updateTournaments(ids, { registration_opens_at: windows[0]!.w.opens, registration_closes_at: closes, published: true });
      if (err) break;
    }
    this.message.set(err ?? `Inscriptions ouvertes pour ${windows.length} tournoi(s)${skipped ? `, ${skipped} ignoré(s)` : ''}.`);
    if (!err) this.picked.set(new Set());
  }

  protected toggleRegs(id: string): void {
    this.detail.update((d) => (d === id ? null : id));
    this.target.set(null);
  }

  /** Inscriptions actives d'un tournoi (hors refusées), dans l'ordre d'arrivée. */
  protected regs(id: string) {
    return this.allRegs(id).filter((r) => r.status !== 'declined');
  }

  /** Toutes les inscriptions, refusées comprises (elles restent visibles pour pouvoir être rétablies). */
  protected allRegs(id: string) {
    return this.acc
      .registrations()
      .filter((r) => r.tournament_id === id)
      .flatMap((r) => {
        const team = this.acc.teams().find((x) => x.id === r.team_id);
        return team ? [{ id: r.id, team: team.name, club: team.club.name, clubId: team.club.id, at: r.registered_at, status: r.status }] : [];
      })
      .sort((a, b) => a.at.localeCompare(b.at))
      .map((r) => ({ ...r, at: new Date(r.at).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }), raw: r.at }));
  }

  protected sizes(t: TournamentRow): number[] {
    const feria = t.season_dates.kind === 'feria';
    return [...new Set(FORMATS.filter((f) => f.feria === feria).map((f) => f.teams))].sort((a, b) => a - b);
  }

  /** Nombre d'équipes visé : le choix de l'administrateur, sinon la taille exacte ou la plus grande qui tient. */
  protected targetSize(t: TournamentRow): number | null {
    const kept = this.regs(t.id).filter((r) => r.status === 'accepted').length;
    // Une sélection déjà faite sert de cible quand elle correspond à un format ; sinon on part du nombre d'inscrites.
    if (kept > 0 && this.sizes(t).includes(kept)) return this.target() ?? kept;
    return this.target() ?? fittingSize(this.regs(t.id).length, this.sizes(t)).size;
  }

  protected summary(t: TournamentRow): string {
    const n = this.regs(t.id).length;
    if (n === 0) return 'Aucune inscription pour le moment.';
    const kept = this.regs(t.id).filter((r) => r.status === 'accepted').length;
    const waiting = this.regs(t.id).filter((r) => r.status === 'waiting').length;
    const todo = this.regs(t.id).filter((r) => r.status === 'registered').length;
    const rest = `${waiting ? `, ${waiting} en liste d'attente` : ''}${todo ? `, ${todo} à traiter` : ''}`;
    if (kept > 0 && this.sizes(t).includes(kept)) return `${kept} équipes retenues${rest} : la sélection correspond à un format. Prépare le programme depuis Tournois.`;
    if (kept > 0) return `${kept} équipes retenues${rest} : aucun format à ${kept}. Ajuste la sélection (Retenir / Attente).`;
    const fit = fittingSize(n, this.sizes(t));
    if (fit.exact) return `${n} équipes inscrites : correspond à un format, il suffit de valider.`;
    return fit.size ? `${n} équipes inscrites : aucun format à ${n}. Retenir ${fit.size} équipes (une par club, puis premier arrivé, premier servi) ; les autres passent en liste d'attente.` : `${n} équipes inscrites : pas assez pour un format.`;
  }

  protected selectLabel(t: TournamentRow): string {
    const size = this.targetSize(t);
    return this.regs(t.id).length === size ? `Valider les ${size} équipes` : `Sélectionner ${size} équipes (un club d'abord, puis ordre d'arrivée)`;
  }

  protected statusLabel(s: string): string {
    return ({ registered: 'À traiter', accepted: 'Retenue', waiting: "Liste d'attente", declined: 'Refusée' } as Record<string, string>)[s] ?? s;
  }

  protected async select(t: TournamentRow): Promise<void> {
    const size = this.targetSize(t);
    if (!size) return;
    const regs = this.regs(t.id).map((r) => ({ id: r.id, clubId: r.clubId, at: r.raw }));
    const { accepted, waiting } = proposeSelection(regs, size);
    const err = (await this.acc.setRegistrationStatus(accepted, 'accepted')) ?? (await this.acc.setRegistrationStatus(waiting, 'waiting'));
    this.message.set(err ?? `${accepted.length} équipe(s) retenue(s)${waiting.length ? `, ${waiting.length} en liste d'attente` : ''}.`);
  }

  protected async setStatus(id: string, status: 'registered' | 'accepted' | 'waiting' | 'declined'): Promise<void> {
    this.message.set((await this.acc.setRegistrationStatus([id], status)) ?? '');
  }

  protected edit(t: TournamentRow): void {
    this.message.set('');
    this.editing.set(t.id);
    this.opens.set(toLocalInput(t.registration_opens_at));
    this.closes.set(toLocalInput(t.registration_closes_at));
    this.published.set(t.published);
  }

  protected async save(t: TournamentRow): Promise<void> {
    const err = await this.acc.updateTournament(t.id, {
      registration_opens_at: fromLocalInput(this.opens()),
      registration_closes_at: fromLocalInput(this.closes()),
      published: this.published(),
    });
    this.message.set(err ?? '');
    if (!err) this.editing.set(null);
  }
}
