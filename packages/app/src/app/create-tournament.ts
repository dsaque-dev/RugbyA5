import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { composePools, recommendHalfMinutes, refereeClubConflicts, seededRandom, slotCount, type CategoryCode } from '@rugby-a5/rules';
import { CATEGORY_LABELS, FORMATS, programFor, type FormatChoice } from './formats';
import type { StoredTournament } from './storage';
import { AccountService, TEAM_CATEGORIES } from './account.service';
import { ConfirmService } from './confirm';
import { defaultStart, weekendDay } from './hosting';
import { dateLabel, frWeekend } from './season-calendar';
import { TournamentService } from './tournament.service';

interface TeamRow {
  /** Équipe de la base retenue pour cette ligne (vide en saisie libre). */
  teamId: string;
  name: string;
  club: string;
  clubCode: string;
  category: CategoryCode;
  rank: string;
}

@Component({
  selector: 'app-create-tournament',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section>
      <h2>Nouveau tournoi</h2>
      <label>Type de tournoi
        <select (change)="setKind(val($event))">
          <option value="" [selected]="!kind()">Open ou féria…</option>
          <option value="open" [selected]="kind() === 'open'">Open</option>
          <option value="feria" [selected]="kind() === 'feria'">Féria</option>
        </select>
      </label>
      @if (calendar().length > 0) {
        <label>Date du calendrier
          <select (change)="setCalendarDate(val($event))">
            <option value="" [selected]="!dateId()">Choisir…</option>
            @for (d of calendar(); track d.id) {
              <option [value]="d.id" [selected]="d.id === dateId()">{{ d.label }} · {{ d.weekend }}</option>
            }
          </select>
        </label>
      }
      <label>Jour
        <input type="date" [value]="date()" [attr.min]="weekendMin()" [attr.max]="weekendMax()" (input)="date.set(val($event))" />
      </label>
      @if (kind() !== 'feria' && !format().feria) {
        <label>Catégorie
          <select (change)="setCategory(val($event))">
            <option value="" [selected]="!category()">Choisir…</option>
            @for (c of openCategories; track c[0]) {
              <option [value]="c[0]" [selected]="c[0] === category()">{{ c[1] }}</option>
            }
          </select>
        </label>
      }
      <label>Nom <input [value]="name()" (input)="editName(val($event))" placeholder="D5 Open masculin" /></label>
      <label>Format
        <select (change)="setFormat(val($event))">
          @for (f of availableFormats(); track f.key) {
            <option [value]="f.key" [selected]="f.key === format().key">{{ f.label }}{{ f.confirmed ? '' : ' (à confirmer)' }}</option>
          }
        </select>
      </label>
      @if (format().note) { <p class="muted">{{ format().note }}</p> }

      @if (candidates().length > 0) {
        <h3>Équipes inscrites</h3>
        <p class="muted">
          {{ chosenCount() }} sélectionnée(s). Coche les équipes du tournoi : leurs informations remplissent la liste ci-dessous
          et le format s'adapte au nombre d'équipes.
        </p>
        @for (c of candidates(); track c.team.id) {
          <label class="inline">
            <input type="checkbox" [checked]="chosen().has(c.team.id)" (change)="toggle(c.team.id)" />
            {{ c.team.name }} <span class="muted">({{ c.team.club.name }}{{ c.note }})</span>
          </label>
        }
        @if (chosenCount() > 0 && !formatFits()) {
          <p class="warn">Aucun format de {{ chosenCount() }} équipes : le format choisi en prévoit {{ format().teams }}.</p>
        }
      }

      <h3>Équipes ({{ format().teams }})</h3>
      @for (t of teams(); track $index) {
        <div class="team">
          @if (candidates().length > 0) {
            <select (change)="pickTeam($index, val($event))" [attr.aria-label]="'Équipe ' + ($index + 1)">
              <option value="" [selected]="!t.teamId">Choisir une équipe…</option>
              @for (c of candidates(); track c.team.id) {
                <option [value]="c.team.id" [selected]="c.team.id === t.teamId" [disabled]="usedElsewhere(c.team.id, $index)">
                  {{ c.team.name }} ({{ c.team.club.name }}){{ c.registered ? ' · inscrite' : c.note === ' · non inscrite' ? '' : c.note }}
                </option>
              }
            </select>
          }
          <input [value]="t.name" (input)="editRowName($index, val($event))" [placeholder]="candidates().length > 0 ? 'ou saisir une équipe' : 'Équipe ' + ($index + 1)" />
          <input [value]="t.club" (input)="update($index, 'club', val($event))" placeholder="Club" />
          <input [value]="t.clubCode" (input)="update($index, 'clubCode', val($event))" placeholder="Code club" />
          @if (format().feria) {
            <select (change)="update($index, 'category', val($event))">
              @for (c of categories; track c[0]) {
                <option [value]="c[0]" [selected]="c[0] === t.category">{{ c[1] }}</option>
              }
            </select>
          } @else {
            <input class="rank" type="number" min="1" [value]="t.rank" (input)="update($index, 'rank', val($event))" placeholder="Rang rég." />
          }
        </div>
      }
      <p class="muted">
        Le rang régional sert à répartir les équipes dans les poules en serpentin. Sans rang, le tirage est au sort.
        Les équipes d'un même club sont séparées quand c'est possible.
      </p>

      <h3>Horaires</h3>
      <label>Premier match <input type="time" [value]="start()" (input)="start.set(val($event))" /></label>
      <label>Durée disponible@if (!windowTouched()) { <span class="muted">(proposée d'après le programme)</span> }
        <select (change)="setWindow(+val($event))">
          @for (w of windows; track w) { <option [value]="w" [selected]="w === window()">{{ hours(w) }}</option> }
        </select>
        <span class="muted"> · fin du tournoi à {{ endTime() }}</span>
      </label>
      <p class="muted">
        Le programme compte {{ slots() }} créneaux de {{ slotMinutes() }} min (2 × {{ half() }} min de jeu + {{ transition() }} min de transition) :
        dernier match à {{ clock(lastMatchStart()) }}, fin du programme à {{ clock(programEnd()) }}.
        @if (windowTouched() && window() > spanRounded()) {
          <button type="button" class="link" (click)="resetWindow()">Utiliser la durée calculée ({{ hours(spanRounded()) }})</button>
        }
      </p>
      <label>Transition entre deux matchs (minutes) <input type="number" min="0" [value]="transition()" (input)="transition.set(+val($event))" /></label>
      <label>Durée d'une mi-temps (minutes)
        <input type="number" min="3" max="10" [value]="half()" (input)="half.set(+val($event))" />
      </label>
      @if (recommended() !== null) {
        <p class="muted">Durée recommandée : {{ recommended() }} min (60 min de jeu maximum par équipe).
          @if (half() !== recommended()) { <button type="button" class="link" (click)="half.set(recommended()!)">Utiliser {{ recommended() }} min</button> }
        </p>
      } @else {
        <p class="warn">Aucune durée de 5 à 7 minutes ne tient dans la plage disponible.</p>
      }

      @if (error()) { <p class="warn">{{ error() }}</p> }
      <button type="button" class="primary" [disabled]="!canCreate()" (click)="create()">Créer et composer les poules</button>
    </section>
  `,
})
export class CreateTournament {
  private readonly svc = inject(TournamentService);
  private readonly dialog = inject(ConfirmService);
  /** Tournoi attribué dont on prépare le programme : date, catégorie, jour et heure sont préremplis. */
  readonly forTournament = input<string | null>(null);
  private preparedFor = '';
  readonly created = output<void>();

  protected readonly formats = FORMATS;
  protected readonly categories = Object.entries(CATEGORY_LABELS);
  protected readonly openCategories = Object.entries(TEAM_CATEGORIES);
  /** Durées disponibles : de 1 h à 8 h par tranches de 15 minutes. */
  protected readonly windows = Array.from({ length: 29 }, (_, i) => 60 + i * 15);
  protected readonly category = signal('');
  protected readonly kind = signal<'' | 'open' | 'feria'>('');
  protected readonly dateId = signal('');
  protected readonly nameTouched = signal(false);
  protected readonly chosen = signal<ReadonlySet<string>>(new Set());
  private readonly teamsTouched = signal(false);
  private readonly acc = inject(AccountService);

  constructor() {
    // Les inscriptions (ou leur sélection par l'administrateur) évoluent pendant que le formulaire est ouvert : tant que les équipes n'ont pas été cochées à la main, on les suit.
    effect(() => {
      const wanted = this.candidates().filter((c) => c.registered).map((c) => c.team.id).join(',');
      untracked(() => {
        if (!this.linked() || this.teamsTouched() || !wanted) return;
        if ([...this.chosen()].sort().join(',') !== wanted.split(',').sort().join(',')) this.preselect();
      });
    });
    effect(() => {
      const id = this.forTournament();
      const t = id ? this.acc.tournaments().find((x) => x.id === id) : undefined;
      const entry = t ? this.calendar().find((d) => d.kind === t.season_dates.kind && d.round === t.season_dates.round_number && (t.date === d.saturday || t.date === weekendDay(d.saturday, 'sunday'))) : undefined;
      if (!t || !entry || this.preparedFor === t.id) return;
      this.preparedFor = t.id;
      untracked(() => {
        this.setCalendarDate(entry.id);
        if (t.category) this.setCategory(t.category);
      });
    });
  }

  /** Dates du calendrier de la saison, filtrées par type quand il est choisi. */
  protected readonly calendar = computed(() =>
    this.acc
      .seasons()
      .flatMap((s) => s.season_dates.map((d) => ({ ...d, id: `${s.id}|${d.kind}|${d.round_number}`, season: s.label })))
      .filter((d) => d.kind !== 'final' && (!this.kind() || d.kind === this.kind()))
      .sort((a, b) => a.weekend_start.localeCompare(b.weekend_start))
      .map((d) => ({ id: d.id, kind: d.kind, round: d.round_number, season: d.season, saturday: d.weekend_start, label: dateLabel(d.kind, d.round_number), weekend: frWeekend(d.weekend_start) })),
  );
  /** Tournoi du calendrier déjà attribué en base (même date et même catégorie), s'il existe. */
  private readonly linked = computed(() => {
    const d = this.calendar().find((x) => x.id === this.dateId());
    if (!d) return undefined;
    return this.acc.tournaments().find((t) => t.season_dates.kind === d.kind && t.season_dates.round_number === d.round && (d.kind === 'feria' || t.category === (this.category() || null)));
  });

  /** Équipes qu'on peut retenir : d'abord les inscrites, puis les autres équipes de la catégorie. */
  protected readonly candidates = computed(() => {
    const t = this.linked();
    const feria = this.kind() === 'feria' || this.format().feria;
    if (!t && !(this.category() && !feria)) return [];
    const active = t ? this.acc.registrations().filter((r) => r.tournament_id === t.id && (r.status === 'registered' || r.status === 'accepted')) : [];
    // Une fois la sélection faite par l'administrateur, seules les équipes retenues sont proposées.
    const regs = active.some((r) => r.status === 'accepted') ? active.filter((r) => r.status === 'accepted') : active;
    const registeredIds = new Set(regs.map((r) => r.team_id));
    const teams = this.acc.teams().filter((team) => registeredIds.has(team.id) || (!feria && team.category === this.category()));
    return teams
      .map((team) => ({ team, registered: registeredIds.has(team.id), note: this.noteFor(t?.id, team.id, registeredIds.has(team.id)), category: regs.find((r) => r.team_id === team.id)?.category ?? team.category }))
      .sort((a, b) => Number(b.registered) - Number(a.registered) || a.team.name.localeCompare(b.team.name));
  });
  /** Mention après le nom de l'équipe : inscrite, en liste d'attente, refusée ou non inscrite. */
  private noteFor(tournamentId: string | undefined, teamId: string, registered: boolean): string {
    if (registered) return ' · inscrite';
    const status = this.acc.registrations().find((r) => r.tournament_id === tournamentId && r.team_id === teamId)?.status;
    if (status === 'waiting') return " · liste d'attente";
    if (status === 'declined') return ' · refusée';
    return status === 'registered' ? ' · inscrite, non retenue' : ' · non inscrite';
  }
  protected readonly chosenCount = computed(() => this.candidates().filter((c) => this.chosen().has(c.team.id)).length);
  protected readonly formatFits = computed(() => this.chosenCount() === this.format().teams);
  private readonly picked = computed(() => this.calendar().find((d) => d.id === this.dateId()));
  protected readonly weekendMin = computed(() => this.picked()?.saturday ?? null);
  protected readonly weekendMax = computed(() => {
    const d = this.picked();
    return d ? new Date(new Date(`${d.saturday}T12:00:00Z`).getTime() + 86_400_000).toISOString().slice(0, 10) : null;
  });
  protected readonly availableFormats = computed(() => (this.kind() ? FORMATS.filter((f) => f.feria === (this.kind() === 'feria')) : FORMATS));
  protected readonly name = signal('');
  protected readonly date = signal(new Date().toISOString().slice(0, 10));
  protected readonly format = signal<FormatChoice>(FORMATS[1]!);
  protected readonly teams = signal<TeamRow[]>(this.blank(FORMATS[1]!.teams));
  protected readonly start = signal('09:45');
  private readonly chosenWindow = signal(210);
  protected readonly windowTouched = signal(false);
  protected readonly slots = computed(() => slotCount(programFor(this.format().key)));
  /** Durée d'un créneau : deux mi-temps et la transition. */
  protected readonly slotMinutes = computed(() => 2 * this.half() + this.transition());
  /** Durée du programme, du premier coup de sifflet à la fin du dernier match. */
  private readonly span = computed(() => this.slots() * this.slotMinutes() - this.transition());
  /** Durée calculée, arrondie au quart d'heure supérieur et bornée à la liste proposée. */
  protected readonly spanRounded = computed(() => Math.min(480, Math.max(60, Math.ceil(this.span() / 15) * 15)));
  /** Tant que l'utilisateur n'a rien choisi, la durée disponible suit le programme (nombre de matchs, mi-temps, transition). */
  protected readonly window = computed(() => (this.windowTouched() ? this.chosenWindow() : this.spanRounded()));
  private readonly startMinutes = computed(() => {
    const [h, m] = this.start().split(':').map(Number);
    return (h || 0) * 60 + (m || 0);
  });
  protected readonly lastMatchStart = computed(() => this.startMinutes() + (this.slots() - 1) * this.slotMinutes());
  protected readonly programEnd = computed(() => this.startMinutes() + this.span());

  protected setWindow(minutes: number): void {
    this.chosenWindow.set(minutes);
    this.windowTouched.set(true);
  }

  protected resetWindow(): void {
    this.windowTouched.set(false);
  }

  protected clock(minutes: number): string {
    const t = minutes % (24 * 60);
    return `${Math.floor(t / 60)}h${String(t % 60).padStart(2, '0')}`;
  }
  protected readonly transition = signal(2);
  protected readonly half = signal(7);
  protected readonly error = signal('');

  protected readonly recommended = computed(() =>
    recommendHalfMinutes(programFor(this.format().key), { transitionMinutes: this.transition(), windowMinutes: this.windowTouched() ? this.window() : 100_000 }),
  );
  protected readonly canCreate = computed(
    () => this.name().trim() !== '' && this.teams().every((t) => t.name.trim() !== ''),
  );

  /** Heure de fin : premier match + durée disponible, au format 12h45. */
  protected readonly endTime = computed(() => {
    const [h, m] = this.start().split(':').map(Number);
    const total = ((h || 0) * 60 + (m || 0) + this.window()) % (24 * 60);
    return `${Math.floor(total / 60)}h${String(total % 60).padStart(2, '0')}`;
  });

  protected hours(minutes: number): string {
    const m = minutes % 60;
    return `${Math.floor(minutes / 60)} h${m ? String(m).padStart(2, '0') : ''}`;
  }

  /** Choisit la catégorie ; le nom est proposé s'il est vide ou s'il vient d'un choix précédent. */
  protected setCategory(code: string): void {
    this.category.set(code);
    this.suggestName();
    this.applyAttribution();
    this.preselect();
  }

  /** Tournoi déjà attribué à un club : le jour et la demi-journée attribués sont repris (premier match l'après-midi ou le matin). */
  private applyAttribution(): void {
    const t = this.linked();
    if (!t) return;
    this.date.set(t.date);
    this.start.set(defaultStart(t.half_day));
  }

  /** Retient d'office les équipes inscrites au tournoi choisi. */
  private preselect(): void {
    this.chosen.set(new Set(this.candidates().filter((c) => c.registered).map((c) => c.team.id)));
    this.fillTeams();
  }

  protected toggle(teamId: string): void {
    this.teamsTouched.set(true);
    const next = new Set(this.chosen());
    if (next.has(teamId)) next.delete(teamId);
    else next.add(teamId);
    this.chosen.set(next);
    this.fillTeams();
  }

  /** Remplit la liste des équipes avec les équipes retenues et choisit le format qui correspond à leur nombre. */
  private fillTeams(): void {
    const picked = this.candidates().filter((c) => this.chosen().has(c.team.id));
    if (picked.length === 0) return;
    const fit = this.availableFormats().filter((f) => f.teams === picked.length).sort((a, b) => Number(b.confirmed) - Number(a.confirmed))[0];
    if (fit && fit.key !== this.format().key) this.setFormat(fit.key);
    const manual = this.teams().filter((r) => !r.teamId && r.name.trim() !== '');
    const rows: TeamRow[] = [...picked.map((c) => ({
      teamId: c.team.id,
      name: c.team.name,
      club: c.team.club.name,
      clubCode: c.team.club.code,
      category: (c.category === 'M50' ? 'MIXTE' : c.category) as CategoryCode,
      rank: this.rankOf(c.team.id, c.team.category),
    })), ...manual];
    const size = Math.max(this.format().teams, rows.length);
    this.teams.set([...rows, ...this.blank(size - rows.length)]);
  }

  private rankOf(teamId: string, category: string): string {
    return String(this.acc.rankings().find((r) => r.team_id === teamId && r.category === category)?.rank ?? '');
  }

  /** Une équipe déjà retenue sur une autre ligne n'est plus proposée. */
  protected usedElsewhere(teamId: string, row: number): boolean {
    return this.teams().some((r, i) => i !== row && r.teamId === teamId);
  }

  /** Choix d'une équipe dans la liste d'une ligne : nom, club, code club, catégorie jouée et rang régional se remplissent. */
  protected pickTeam(row: number, teamId: string): void {
    const c = this.candidates().find((x) => x.team.id === teamId);
    this.teams.update((ts) =>
      ts.map((t, i) =>
        i !== row
          ? t
          : c
            ? { teamId, name: c.team.name, club: c.team.club.name, clubCode: c.team.club.code, category: (c.category === 'M50' ? 'MIXTE' : c.category) as CategoryCode, rank: this.rankOf(c.team.id, c.team.category) }
            : { teamId: '', name: '', club: '', clubCode: '', category: 'MIXTE' as CategoryCode, rank: '' },
      ),
    );
    this.syncChosen();
  }

  /** Modifier le nom à la main détache la ligne de l'équipe de la base. */
  protected editRowName(row: number, value: string): void {
    this.teams.update((ts) => ts.map((t, i) => (i === row ? { ...t, name: value, teamId: '' } : t)));
    this.syncChosen();
  }

  private syncChosen(): void {
    this.chosen.set(new Set(this.teams().map((r) => r.teamId).filter(Boolean)));
  }

  protected editName(value: string): void {
    this.name.set(value);
    this.nameTouched.set(true);
  }

  /** Nom proposé d'après le calendrier, le type et la catégorie (sauf si l'utilisateur l'a modifié). */
  private suggestName(): void {
    if (this.nameTouched()) return;
    const d = this.picked();
    const feria = this.kind() === 'feria' || this.format().feria;
    const what = feria ? 'Féria' : (TEAM_CATEGORIES[this.category()] ?? 'Open');
    this.name.set([d?.label, what].filter(Boolean).join(' '));
  }

  protected setKind(value: string): void {
    this.kind.set(value as '' | 'open' | 'feria');
    if (this.picked() === undefined) this.dateId.set('');
    const list = this.availableFormats();
    if (!list.some((f) => f.key === this.format().key) && list[0]) this.setFormat(list[0].key);
    this.suggestName();
    this.preselect();
  }

  protected setCalendarDate(id: string): void {
    this.dateId.set(id);
    const d = this.calendar().find((x) => x.id === id);
    if (d) {
      if (!this.kind()) this.setKind(d.kind);
      this.date.set(this.weekendMax() ?? d.saturday);
    }
    this.suggestName();
    this.applyAttribution();
    this.preselect();
  }

  protected val(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }

  private blank(n: number): TeamRow[] {
    return Array.from({ length: n }, () => ({ teamId: '', name: '', club: '', clubCode: '', category: 'MIXTE' as CategoryCode, rank: '' }));
  }

  protected setFormat(key: string): void {
    const f = FORMATS.find((x) => x.key === key)!;
    this.format.set(f);
    const old = this.teams();
    this.teams.set(Array.from({ length: f.teams }, (_, i) => old[i] ?? this.blank(1)[0]!));
    this.half.set(this.recommended() ?? 6);
    this.suggestName();
  }

  protected update(i: number, field: keyof TeamRow, value: string): void {
    this.teams.update((ts) => ts.map((t, k) => (k === i ? { ...t, [field]: value } : t)));
  }

  /** Informations du calendrier retenues pour l'en-tête de la feuille de programme. */
  private calendarInfo(): { dateLabel?: string; season?: string; host?: string } {
    const d = this.picked();
    if (!d) return {};
    const host = this.linked()?.clubs?.name;
    return { dateLabel: d.label, season: d.season, ...(host ? { host } : {}) };
  }

  protected async create(): Promise<void> {
    const f = this.format();
    const program = programFor(f.key);
    const rows = this.teams();
    const ids = rows.map((_, i) => `t${i + 1}`);
    const seed = Date.now() % 2147483647;
    try {
      const assignment = composePools(
        program,
        rows.map((r, i) => ({
          id: ids[i]!,
          ...(r.rank !== '' ? { regionalRank: Number(r.rank) } : {}),
          ...(r.club.trim() ? { club: r.club.trim().toLowerCase() } : {}),
        })),
        seededRandom(seed),
      );
      const clash = refereeClubConflicts(program, assignment, rows.map((r, i) => ({ id: ids[i]!, ...(r.club.trim() ? { club: r.club.trim().toLowerCase() } : {}) })));
      if (clash.length > 0) {
        const ok = await this.dialog.ask(
          `Avec ces équipes, ${clash.length} match${clash.length > 1 ? 's seraient arbitrés' : ' serait arbitré'} par une équipe du même club qu'une des équipes qui jouent, et le tirage ne peut pas l'éviter. Continuer quand même ?`,
          'Continuer',
        );
        if (!ok) return;
      }
      const [h, m] = this.start().split(':').map(Number);
      const stored: StoredTournament = {
        id: crypto.randomUUID(),
        name: this.name().trim(),
        date: this.date(),
        ...(!f.feria && this.category() ? { category: this.category() } : {}),
        ...this.calendarInfo(),
        ...(this.linked() ? { dbTournamentId: this.linked()!.id } : {}),
        formatKey: f.key,
        assignment: { ...assignment },
        teams: rows.map((r, i) => ({
          id: ids[i]!,
          name: r.name.trim(),
          ...(r.teamId ? { dbTeamId: r.teamId } : {}),
          ...(f.feria ? { category: r.category } : {}),
          ...(r.club.trim() ? { club: r.club.trim() } : {}),
          ...(r.clubCode.trim() ? { clubCode: r.clubCode.trim() } : {}),
        })),
        halfMinutes: this.half(),
        transitionMinutes: this.transition(),
        startMinutes: (h ?? 9) * 60 + (m ?? 0),
        seed,
        createdAt: new Date().toISOString(),
      };
      const published = this.linked() && this.acc.publicTournaments().some((p) => p.id === this.linked()!.id && p.live);
      const onDevice = this.linked() && this.svc.list().some((l) => l.dbTournamentId === this.linked()!.id);
      if (published || onDevice) {
        const ok = await this.dialog.ask(
          'Un programme existe déjà pour ce tournoi (publié ou sur un autre appareil). Le créer de nouveau le remplacera, scores compris. Continuer ?',
          'Remplacer le programme',
          true,
        );
        if (!ok) return;
      }
      await this.svc.create(stored);
      this.created.emit();
    } catch (e) {
      this.error.set((e as Error).message);
    }
  }
}
