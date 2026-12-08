import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { SeasonForm } from './season-form';
import { AccountService, TEAM_CATEGORIES, type Club } from './account.service';

@Component({
  selector: 'app-account',
  imports: [SeasonForm],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section>
      <h2>Mon compte</h2>
      @if (!acc.signedIn()) {
        <p class="muted">Connecte-toi pour inscrire tes équipes. Un lien de connexion t'est envoyé par e-mail, sans mot de passe. Le suivi des tournois sur cet appareil fonctionne sans compte.</p>
        <label>E-mail <input type="email" [value]="email()" (input)="email.set(val($event))" placeholder="prenom@club.fr" /></label>
        <button type="button" class="primary" [disabled]="!email().includes('@')" (click)="send()">Recevoir le lien</button>
        @if (sent()) { <p>Lien envoyé : ouvre l'e-mail sur cet appareil et clique dessus.</p> }
      } @else {
        <p>Connecté : <strong>{{ acc.email() }}</strong>
          <button type="button" class="link" (click)="acc.signOut()">Se déconnecter</button></p>

        <nav class="tabs">
          <button type="button" [class.active]="tab() === 'equipes'" (click)="go('equipes')">Mes équipes</button>
          @if (acc.isAdmin()) {
            <button type="button" [class.active]="tab() === 'toutes'" (click)="go('toutes')">Toutes les équipes</button>
            <button type="button" [class.active]="tab() === 'clubs'" (click)="go('clubs')">Clubs</button>
            <button type="button" [class.active]="tab() === 'saisons'" (click)="go('saisons')">Saisons</button>
          }
        </nav>

        @if (tab() === 'equipes') {
          @for (t of acc.teams(); track t.id) {
            <div class="card static"><strong>{{ t.name }}</strong><span>{{ labels[t.category] }} · {{ t.club.name }} ({{ t.club.code }})</span></div>
          } @empty {
            <p class="muted">Aucune équipe pour l'instant.</p>
          }
          <h3>Nouvelle équipe</h3>
          <label>Code club <input [value]="clubCode()" (input)="clubCode.set(val($event))" /></label>
          <label>Nom de l'équipe <input [value]="teamName()" (input)="teamName.set(val($event))" placeholder="Funky Five Bears" /></label>
          <label>Catégorie
            <select (change)="category.set(val($event))">
              @for (c of categories; track c[0]) { <option [value]="c[0]" [selected]="c[0] === category()">{{ c[1] }}</option> }
            </select>
          </label>
          <button type="button" class="primary" [disabled]="!clubCode() || !teamName()" (click)="addTeam()">Créer l'équipe</button>
        } @else if (tab() === 'toutes' && acc.isAdmin()) {
          <label>Catégorie
            <select (change)="filter.set(val($event))">
              <option value="" [selected]="!filter()">Toutes</option>
              @for (c of categories; track c[0]) { <option [value]="c[0]" [selected]="c[0] === filter()">{{ c[1] }}</option> }
            </select>
          </label>
          <p class="muted">{{ shown().length }} équipe(s)</p>
          @for (t of shown(); track t.id) {
            <div class="card static"><strong>{{ t.name }}</strong><span>{{ labels[t.category] }} · {{ t.club.name }} ({{ t.club.code }})</span></div>
          } @empty {
            <p class="muted">Aucune équipe.</p>
          }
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
        } @else if (tab() === 'saisons' && acc.isAdmin()) {
          <app-season-form />
        }
      }
      @if (message()) { <p class="danger">{{ message() }}</p> }
    </section>
  `,
})
export class Account {
  protected readonly acc = inject(AccountService);
  protected readonly labels = TEAM_CATEGORIES;
  protected readonly categories = Object.entries(TEAM_CATEGORIES);
  protected readonly tab = signal<'equipes' | 'toutes' | 'clubs' | 'saisons'>('equipes');
  protected readonly filter = signal('');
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
  protected readonly clubCode = signal('');
  protected readonly teamName = signal('');
  protected readonly category = signal('OPEN_M');
  protected readonly newCode = signal('');
  protected readonly newName = signal('');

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
    if (!confirm(`Supprimer le club « ${c.name} » ?`)) return;
    this.message.set((await this.acc.deleteClub(c.id)) ?? '');
  }

  protected go(tab: 'equipes' | 'toutes' | 'clubs' | 'saisons'): void {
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

  protected async addTeam(): Promise<void> {
    const err = await this.acc.addTeam(this.clubCode(), this.teamName(), this.category());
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
