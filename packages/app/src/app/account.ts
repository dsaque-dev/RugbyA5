import { ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal, OnInit, signal } from '@angular/core';
import { ScorersTab } from './scorers-tab';
import { SheetsOrganizer } from './sheets-organizer';
import { AccountsAdmin } from './accounts-admin';
import { HostingAdmin } from './hosting-admin';
import { HostingOffers } from './hosting-offers';
import { RegistrationsTab } from './registrations-tab';
import { TournamentsAdmin } from './tournaments-admin';
import { TeamsList } from './teams-list';
import { SeasonForm } from './season-form';
import { ConfirmService } from './confirm';
import { AccountService, TEAM_CATEGORIES, type Club } from './account.service';

type Tab = 'equipes' | 'inscriptions' | 'feuilles' | 'marque' | 'candidatures' | 'attribution' | 'tournois' | 'toutes' | 'clubs' | 'saisons' | 'comptes';

@Component({
  selector: 'app-account',
  imports: [AccountsAdmin, ScorersTab, SheetsOrganizer, HostingAdmin, HostingOffers, RegistrationsTab, SeasonForm, TeamsList, TournamentsAdmin],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section>
      <h2>{{ scope() === 'admin' ? 'Administration' : 'Mon compte' }}</h2>
      @if (!acc.signedIn()) {
        <p class="muted">Connecte-toi pour inscrire tes équipes. Un lien de connexion t'est envoyé par e-mail, sans mot de passe. Le suivi des tournois sur cet appareil fonctionne sans compte.</p>
        <label>E-mail <input type="email" [value]="email()" (input)="email.set(val($event))" placeholder="prenom@club.fr" /></label>
        <button type="button" class="primary" [disabled]="!email().includes('@')" (click)="send()">Recevoir le lien</button>
        @if (sent()) {
          <p>E-mail envoyé. Clique sur le lien depuis cet appareil, ou saisis ici le code à 6 chiffres reçu (utile si tu lis l'e-mail sur un autre appareil).</p>
          <label>Code à 6 chiffres <input inputmode="numeric" autocomplete="one-time-code" maxlength="6" [value]="code()" (input)="code.set(val($event))" /></label>
          <button type="button" class="primary" [disabled]="code().trim().length < 6" (click)="verify()">Valider le code</button>
        }
      } @else if (scope() === 'admin' && !acc.isAdmin()) {
        <p class="muted">Réservé aux administrateurs de la ligue.</p>
      } @else {
        @if (scope() === 'account') {
        <p>Connecté : <strong>{{ acc.email() }}</strong>
          <button type="button" class="link" (click)="acc.signOut()">Se déconnecter</button></p>
        <p class="muted">Rôle : <strong>{{ acc.roleLabels().join(' · ') }}</strong></p>
        }

        <nav class="tabs">
          @if (scope() === 'account') {
            <button type="button" [class.active]="tab() === 'equipes'" (click)="go('equipes')">Mes équipes</button>
            <button type="button" [class.active]="tab() === 'inscriptions'" (click)="go('inscriptions')">Inscriptions</button>
            @if (acc.organizes()) {
              <button type="button" [class.active]="tab() === 'feuilles'" (click)="go('feuilles')">Feuilles de match</button>
              <button type="button" [class.active]="tab() === 'marque'" (click)="go('marque')">Organisation</button>
            }
            @if (acc.myClubs().length > 0) {
              <button type="button" [class.active]="tab() === 'candidatures'" (click)="go('candidatures')">Candidatures</button>
            }
          } @else if (acc.isAdmin()) {
            <button type="button" [class.active]="tab() === 'attribution'" (click)="go('attribution')">Attribution</button>
            <button type="button" [class.active]="tab() === 'toutes'" (click)="go('toutes')">Toutes les équipes</button>
            <button type="button" [class.active]="tab() === 'tournois'" (click)="go('tournois')">Tournois</button>
            <button type="button" [class.active]="tab() === 'clubs'" (click)="go('clubs')">Clubs</button>
            <button type="button" [class.active]="tab() === 'saisons'" (click)="go('saisons')">Saisons</button>
            <button type="button" [class.active]="tab() === 'comptes'" (click)="go('comptes')">Comptes</button>
          }
        </nav>
        @if (message()) { <p class="banner">{{ message() }}</p> }

        @if (tab() === 'equipes') {
          <h3>Nouvelle équipe</h3>
          <label>Club (code ou nom)
            <input [value]="clubQuery()" (input)="searchClub(val($event))" placeholder="Tape le code ou le nom du club" autocomplete="off" />
          </label>
          @if (pickedClub(); as c) {
            <p class="picked">✓ {{ c.name }} <span class="muted">({{ c.code }})</span></p>
          } @else if (clubQuery().trim()) {
            @for (c of suggestions(); track c.id) {
              <button type="button" class="suggestion" (click)="pickClub(c)">{{ c.name }} <span class="muted">({{ c.code }})</span></button>
            } @empty {
              <p class="muted">Aucun club trouvé : demande à l'administrateur de le créer.</p>
            }
          }
          <label>Nom de l'équipe <input [value]="teamName()" (input)="teamName.set(val($event))" placeholder="Funky Five Bears" /></label>
          <label>Catégorie
            <select (change)="category.set(val($event))">
              @for (c of categories; track c[0]) { <option [value]="c[0]" [selected]="c[0] === category()">{{ c[1] }}</option> }
            </select>
          </label>
          <button type="button" class="primary" [disabled]="!pickedClub() || !teamName()" (click)="addTeam()">Créer l'équipe</button>

          <h3>Mes équipes</h3>
          <label>Catégorie
            <select (change)="mineFilter.set(val($event))">
              <option value="" [selected]="!mineFilter()">Toutes</option>
              @for (c of categories; track c[0]) { <option [value]="c[0]" [selected]="c[0] === mineFilter()">{{ c[1] }}</option> }
            </select>
          </label>
          <p class="muted">{{ mineShown().length }} équipe(s)</p>
          <app-teams-list [teams]="mineShown()" (changed)="message.set('')" />
        } @else if (tab() === 'inscriptions') {
          <app-registrations-tab />
        } @else if (tab() === 'feuilles' && acc.organizes()) {
          <app-sheets-organizer />
        } @else if (tab() === 'marque' && acc.organizes()) {
          <app-scorers-tab />
        } @else if (tab() === 'candidatures') {
          <app-hosting-offers />
        } @else if (tab() === 'attribution' && acc.isAdmin()) {
          <app-hosting-admin />
        } @else if (tab() === 'tournois' && acc.isAdmin()) {
          <app-tournaments-admin />
        } @else if (tab() === 'toutes' && acc.isAdmin()) {
          <label>Catégorie
            <select (change)="filter.set(val($event))">
              <option value="" [selected]="!filter()">Toutes</option>
              @for (c of categories; track c[0]) { <option [value]="c[0]" [selected]="c[0] === filter()">{{ c[1] }}</option> }
            </select>
          </label>
          <p class="muted">{{ shown().length }} équipe(s)</p>
          <app-teams-list [teams]="shown()" (changed)="message.set('')" />
        } @else if (tab() === 'clubs' && acc.isAdmin()) {
          <label>Rechercher <input [value]="clubSearch()" (input)="clubSearch.set(val($event))" placeholder="Nom ou code" /></label>
          <p class="muted">{{ shownClubs().length }} club(s)</p>
          <table class="calendar clubs">
            <thead><tr><th>Code</th><th>Club</th><th>Équipes</th><th></th></tr></thead>
            <tbody>
              @for (c of shownClubs(); track c.id) {
                @if (editing() === c.id) {
                  <tr>
                    <td><input [value]="editCode()" (input)="editCode.set(val($event))" /></td>
                    <td><input [value]="editName()" (input)="editName.set(val($event))" /></td>
                    <td>{{ teamCount(c.id) }}</td>
                    <td class="actions">
                      <button type="button" class="primary" [disabled]="!editCode() || !editName()" (click)="saveClub(c.id)">Enregistrer</button>
                      <button type="button" class="link" (click)="editing.set(null)">Annuler</button>
                    </td>
                  </tr>
                } @else {
                  <tr>
                    <td>{{ c.code }}</td>
                    <td>{{ c.name }}</td>
                    <td>{{ teamCount(c.id) }}</td>
                    <td class="actions">
                      <button type="button" class="link" (click)="edit(c)">Modifier</button>
                      <button type="button" class="link danger" (click)="removeClub(c)">Supprimer</button>
                    </td>
                  </tr>
                }
              }
            </tbody>
          </table>
          <button type="button" [class.primary]="!addingClub()" (click)="addingClub.set(!addingClub())">{{ addingClub() ? 'Annuler' : 'Nouveau club' }}</button>
          @if (addingClub()) {
            <div class="grid2">
              <label>Code <input [value]="newCode()" (input)="newCode.set(val($event))" /></label>
              <label>Nom <input [value]="newName()" (input)="newName.set(val($event))" /></label>
            </div>
            <button type="button" class="primary" [disabled]="!newCode() || !newName()" (click)="addClub()">Ajouter le club</button>
          }
        } @else if (tab() === 'comptes' && acc.isAdmin()) {
          <app-accounts-admin />
        } @else if (tab() === 'saisons' && acc.isAdmin()) {
          <app-season-form />
        }
      }
    </section>
  `,
})
export class Account implements OnInit {
  protected readonly acc = inject(AccountService);
  private readonly dialog = inject(ConfirmService);
  protected readonly labels = TEAM_CATEGORIES;
  protected readonly categories = Object.entries(TEAM_CATEGORIES);
  /** « account » : Mon compte (équipes, inscriptions, feuilles, candidatures) ; « admin » : espace Administration. */
  readonly scope = input<'account' | 'admin'>('account');
  protected readonly tab = linkedSignal<Tab>(() => (this.scope() === 'admin' ? 'attribution' : 'equipes'));

  ngOnInit(): void {
    const jump = this.acc.jump();
    if (jump && this.scope() === 'account') this.tab.set(jump.tab);
  }
  protected readonly code = signal('');
  protected readonly mine = computed(() => this.acc.teams().slice().sort((a, b) => a.club.name.localeCompare(b.club.name) || a.category.localeCompare(b.category) || a.name.localeCompare(b.name)));
  protected readonly filter = signal('');
  protected readonly mineFilter = signal('');
  protected readonly mineShown = computed(() => this.mine().filter((t) => !this.mineFilter() || t.category === this.mineFilter()));
  protected readonly clubSearch = signal('');
  protected readonly addingClub = signal(false);
  protected readonly editing = signal<string | null>(null);
  protected readonly editCode = signal('');
  protected readonly editName = signal('');
  protected readonly shownClubs = computed(() => {
    const q = this.clubSearch().trim().toLowerCase();
    return this.acc.clubs().filter((c) => !q || c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q));
  });
  protected readonly shown = computed(() =>
    this.acc
      .teams()
      .filter((t) => !this.filter() || t.category === this.filter())
      .sort((a, b) => a.club.name.localeCompare(b.club.name) || a.category.localeCompare(b.category) || a.name.localeCompare(b.name)),
  );
  protected readonly email = signal('');
  protected readonly sent = signal(false);
  protected readonly message = signal('');
  protected readonly clubQuery = signal('');
  protected readonly picked = signal<Club | null>(null);
  protected readonly pickedClub = this.picked.asReadonly();
  protected readonly suggestions = computed(() => {
    const q = this.clubQuery().trim().toLowerCase();
    return this.acc.clubs().filter((c) => c.code.toLowerCase().includes(q) || c.name.toLowerCase().includes(q)).slice(0, 8);
  });
  protected readonly teamName = signal('');
  protected readonly category = signal('OPEN_M');
  protected readonly newCode = signal('');
  protected readonly newName = signal('');

  /** Saisie dans le champ club : le club est retenu dès que le code est exact ou qu'un seul club correspond au texte. */
  protected searchClub(text: string): void {
    this.clubQuery.set(text);
    this.picked.set(null);
    const q = text.trim().toLowerCase();
    if (!q) return;
    const exact = this.acc.clubs().find((c) => c.code.toLowerCase() === q);
    if (exact) this.pickClub(exact);
  }

  protected pickClub(c: Club): void {
    this.picked.set(c);
    this.clubQuery.set(`${c.name} (${c.code})`);
  }

  protected edit(c: Club): void {
    this.message.set('');
    this.editing.set(c.id);
    this.editCode.set(c.code);
    this.editName.set(c.name);
  }

  protected async saveClub(id: string): Promise<void> {
    const err = await this.acc.updateClub(id, this.editCode(), this.editName());
    this.message.set(err ?? '');
    if (!err) this.editing.set(null);
  }

  protected async removeClub(c: Club): Promise<void> {
    if (!(await this.dialog.ask(`Supprimer le club « ${c.name} » ?`, 'Supprimer', true))) return;
    this.message.set((await this.acc.deleteClub(c.id)) ?? '');
  }

  protected go(tab: Tab): void {
    this.tab.set(tab);
    this.editing.set(null);
    this.message.set('');
  }

  protected teamCount(clubId: string): number {
    return this.acc.teams().filter((t) => t.club.id === clubId).length;
  }

  protected val(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }

  protected async send(): Promise<void> {
    const err = await this.acc.sendMagicLink(this.email(), location.origin + location.pathname);
    this.message.set(err ?? '');
    this.sent.set(!err);
  }

  protected async verify(): Promise<void> {
    const err = await this.acc.verifyCode(this.email(), this.code());
    this.message.set(err ?? '');
    if (!err) this.code.set('');
  }

  protected async addTeam(): Promise<void> {
    const club = this.picked();
    if (!club) return;
    const err = await this.acc.addTeam(club.code, this.teamName(), this.category());
    this.message.set(err ?? '');
    if (!err) this.teamName.set('');
  }

  protected async addClub(): Promise<void> {
    const err = await this.acc.addClub(this.newCode(), this.newName());
    this.message.set(err ?? '');
    if (!err) {
      this.newCode.set('');
      this.newName.set('');
      this.addingClub.set(false);
    }
  }
}
