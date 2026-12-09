import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { AccountService, type AccountRole, type AccountRow } from './account.service';
import { ConfirmService } from './confirm';
import { frDate } from './season-calendar';
import { searchMatches, tournamentTitle } from './tournament-label';

/** Administrateur : comptes, rôles, rattachement aux clubs, invitation, suppression. */
@Component({
  selector: 'app-accounts-admin',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (message()) { <p class="banner">{{ message() }}</p> }
    <div class="invite">
      <label>Inviter par e-mail <input type="email" [value]="invite()" (input)="invite.set(val($event))" placeholder="prenom@club.fr" /></label>
      <button type="button" class="primary" [disabled]="!invite().includes('@')" (click)="sendInvite()">Envoyer le lien de connexion</button>
      <span class="muted">Le compte apparaît dans la liste dès l'envoi (« jamais connecté » jusqu'à sa première connexion) : tu peux déjà lui donner un rôle.</span>
    </div>
    <label>Rechercher <input [value]="search()" (input)="search.set(val($event))" placeholder="Nom, e-mail, club…" /></label>
    <p class="muted">{{ shown().length }} compte(s)</p>
    @for (a of shown(); track a.id) {
      <div class="card static account">
        @if (editing() === a.id) {
          <label>Nom affiché <input [value]="name()" (input)="name.set(val($event))" /></label>
          <button type="button" class="primary" (click)="saveName(a)">Enregistrer</button>
          <button type="button" class="link" (click)="editing.set(null)">Annuler</button>
        } @else {
          <strong>{{ a.display_name || a.email }}</strong>
          <span class="muted">{{ a.display_name ? a.email + ' · ' : '' }}{{ lastSeen(a) }}</span>
          <span class="roles">
            @if (isAdmin(a.id)) { <span class="status">Administrateur</span> }
            @for (r of tournamentRoles(a.id); track r.key) { <span class="status">{{ r.label }}<button type="button" class="link danger" (click)="removeRole(a, r)">×</button></span> }
            @for (c of clubs(a.id); track c.id) { <span class="status">Représentant {{ c.name }}<button type="button" class="link danger" (click)="removeClub(a, c.id)">×</button></span> }
            @if (teamCount(a.id) > 0) { <span class="muted">{{ teamCount(a.id) }} équipe(s)</span> }
          </span>
          <span class="actions">
            <button type="button" class="link" (click)="startEdit(a)">Renommer</button>
            @if (a.id !== acc.userId()) {
              <button type="button" class="link" (click)="toggleAdmin(a)">{{ isAdmin(a.id) ? 'Retirer admin' : 'Nommer admin' }}</button>
              <button type="button" class="link danger" (click)="remove(a)">Supprimer le compte</button>
            } @else {
              <span class="muted">C'est ton compte.</span>
            }
          </span>
          @if (clubFor() === a.id) {
            <select (change)="clubChoice.set(val($event))">
              <option value="">Choisir un club</option>
              @for (c of acc.clubs(); track c.id) { <option [value]="c.id">{{ c.name }} ({{ c.code }})</option> }
            </select>
            <button type="button" class="primary" [disabled]="!clubChoice()" (click)="attach(a)">Rattacher</button>
            <button type="button" class="link" (click)="clubFor.set(null)">Annuler</button>
          } @else {
            <button type="button" class="link" (click)="clubFor.set(a.id); clubChoice.set('')">Rattacher à un club</button>
          }
        }
      </div>
    } @empty {
      <p class="muted">Aucun compte.</p>
    }
  `,
})
export class AccountsAdmin implements OnInit {
  protected readonly acc = inject(AccountService);
  private readonly dialog = inject(ConfirmService);
  protected readonly message = signal('');
  protected readonly search = signal('');
  protected readonly invite = signal('');
  protected readonly editing = signal<string | null>(null);
  protected readonly name = signal('');
  protected readonly clubFor = signal<string | null>(null);
  protected readonly clubChoice = signal('');
  private readonly accounts = signal<AccountRow[]>([]);
  private readonly roles = signal<AccountRole[]>([]);

  protected readonly shown = computed(() => this.accounts().filter((a) => searchMatches(`${a.display_name} ${a.email} ${this.clubs(a.id).map((c) => c.name).join(' ')}`, this.search())));

  ngOnInit(): void {
    void this.load();
  }

  private async load(): Promise<void> {
    const r = await this.acc.loadAccounts();
    this.accounts.set(r.accounts);
    this.roles.set(r.roles);
    if (r.error) this.message.set(r.error);
  }

  protected val(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }

  protected isAdmin(id: string): boolean {
    return this.roles().some((r) => r.user_id === id && r.role === 'admin');
  }

  protected tournamentRoles(id: string): { key: string; label: string; role: 'organizer' | 'scorer'; tournamentId: string }[] {
    return this.roles()
      .filter((r) => r.user_id === id && r.role !== 'admin' && r.tournament_id)
      .map((r) => {
        const t = this.acc.tournaments().find((x) => x.id === r.tournament_id);
        return { key: `${r.role}-${r.tournament_id}`, label: `${r.role === 'organizer' ? 'Organisateur' : 'Table de marque'} ${t ? tournamentTitle(t) : ''}`.trim(), role: r.role as 'organizer' | 'scorer', tournamentId: r.tournament_id! };
      });
  }

  protected clubs(id: string): { id: string; name: string }[] {
    return this.acc
      .members()
      .filter((m) => m.user_id === id)
      .flatMap((m) => {
        const c = this.acc.clubs().find((x) => x.id === m.club_id);
        return c ? [{ id: c.id, name: c.name }] : [];
      });
  }

  protected teamCount(id: string): number {
    return this.acc.teams().filter((t) => t.managerId === id).length;
  }

  protected lastSeen(a: AccountRow): string {
    return a.last_sign_in_at ? `connecté le ${frDate(a.last_sign_in_at.slice(0, 10))}` : 'jamais connecté';
  }

  protected async sendInvite(): Promise<void> {
    const err = await this.acc.sendMagicLink(this.invite(), `${location.origin}${location.pathname}`);
    this.message.set(err ?? `Lien de connexion envoyé à ${this.invite().trim()}.`);
    if (!err) this.invite.set('');
  }

  protected startEdit(a: AccountRow): void {
    this.editing.set(a.id);
    this.name.set(a.display_name);
  }

  protected async saveName(a: AccountRow): Promise<void> {
    const err = await this.acc.renameAccount(a.id, this.name());
    this.message.set(err ?? '');
    if (!err) {
      this.editing.set(null);
      await this.load();
    }
  }

  protected async toggleAdmin(a: AccountRow): Promise<void> {
    const make = !this.isAdmin(a.id);
    const ok = await this.dialog.ask(make ? `Nommer ${a.display_name || a.email} administrateur ? Cette personne verra et modifiera tout.` : `Retirer le rôle d'administrateur à ${a.display_name || a.email} ?`);
    if (!ok) return;
    this.message.set((await this.acc.setAdmin(a.id, make)) ?? '');
    await this.load();
  }

  protected async remove(a: AccountRow): Promise<void> {
    if (!(await this.dialog.ask(`Supprimer le compte de ${a.display_name || a.email} ? Ses rôles et rattachements disparaissent. Impossible s'il gère des équipes.`))) return;
    this.message.set((await this.acc.deleteAccount(a.id)) ?? `Compte de ${a.email} supprimé.`);
    await this.load();
  }

  protected async removeRole(a: AccountRow, r: { role: 'organizer' | 'scorer'; tournamentId: string }): Promise<void> {
    this.message.set((await this.acc.removeTournamentRole(a.id, r.role, r.tournamentId)) ?? '');
    await this.load();
  }

  protected async attach(a: AccountRow): Promise<void> {
    const err = await this.acc.addClubMember(a.email, this.clubChoice());
    this.message.set(err ?? '');
    if (!err) this.clubFor.set(null);
  }

  protected async removeClub(a: AccountRow, clubId: string): Promise<void> {
    this.message.set((await this.acc.removeClubMember(a.id, clubId)) ?? '');
  }
}
