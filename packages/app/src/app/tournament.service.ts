import { Injectable, computed, inject, signal } from '@angular/core';
import { positions, type CategoryCode, type Side } from '@rugby-a5/rules';
import { projectTournament, type SignRole, type TournamentEvent, type TournamentSetup, type TournamentState } from '@rugby-a5/tournament';
import { programFor, rulesFor } from './formats';
import { TournamentSync } from './tournament-sync';
import { LocalStore, signatureId, type StoredSignature, type StoredTournament } from './storage';
import type { Signature } from './signature';

export function toSetup(t: StoredTournament): TournamentSetup {
  const program = programFor(t.formatKey);
  return {
    program,
    assignment: t.assignment,
    teams: t.teams.map((x) => ({
      id: x.id,
      name: x.name,
      ...(x.category ? { category: x.category as CategoryCode } : {}),
      ...(x.club ? { club: x.club } : {}),
      ...(x.clubCode ? { clubCode: x.clubCode } : {}),
    })),
    rules: rulesFor(t.formatKey),
    halfMinutes: t.halfMinutes,
    transitionMinutes: t.transitionMinutes,
    startMinutes: t.startMinutes,
  };
}

@Injectable({ providedIn: 'root' })
export class TournamentService {
  readonly store = new LocalStore();
  private readonly remote = inject(TournamentSync);
  readonly syncStatus = this.remote.status;
  readonly syncMessage = signal('');
  /** Tournoi publié consulté sans compte : aucune saisie possible. */
  readonly readOnly = signal(false);
  /** Signatures des matchs du tournoi ouvert (privées, gardées sur l'appareil). */
  readonly signatures = signal<StoredSignature[]>([]);
  readonly list = signal<StoredTournament[]>([]);
  readonly current = signal<StoredTournament | null>(null);
  private readonly events = signal<TournamentEvent[]>([]);
  /** Événements dont on sait qu'ils sont dans la base. */
  private readonly confirmed = signal<ReadonlySet<string>>(new Set());
  /** Modifications saisies sur l'appareil et pas encore parties. */
  readonly pending = computed(() => (this.current()?.dbTournamentId ? this.events().filter((e) => !this.confirmed().has(e.id)).length : 0));

  readonly setup = computed(() => (this.current() ? toSetup(this.current()!) : null));
  readonly state = computed<TournamentState | null>(() => {
    const s = this.setup();
    return s ? projectTournament(s, this.events()) : null;
  });
  readonly teamName = computed(() => {
    const map = new Map(this.current()?.teams.map((t) => [t.id, t.name]) ?? []);
    return (id: string | undefined) => (id ? map.get(id) ?? id : '?');
  });

  async refresh(): Promise<void> {
    this.list.set(await this.store.listTournaments());
  }

  async create(t: StoredTournament): Promise<void> {
    await this.store.saveTournament(t);
    await this.refresh();
    await this.open(t.id);
    void this.sync();
  }

  async open(id: string): Promise<void> {
    const t = await this.store.getTournament(id);
    if (!t) return;
    this.events.set(await this.store.listEvents(id));
    this.signatures.set(await this.store.listSignatures(id));
    this.readOnly.set(false);
    this.confirmed.set(new Set());
    this.current.set(t);
    // Scores saisis hors ligne avant la fermeture de l'appli : ils partent dès l'ouverture du tournoi.
    void this.sync();
  }

  /** Ouvre un tournoi publié, en lecture seule, depuis la base. Renvoie false si son programme n'est pas publié. */
  async openPublic(dbId: string): Promise<boolean> {
    const found = await this.remote.fetchPublic(dbId);
    if (!found) return false;
    this.events.set(found.events);
    this.signatures.set([]);
    this.readOnly.set(true);
    this.current.set(found.tournament);
    return true;
  }

  /**
   * Ouvre en saisie un tournoi du calendrier : la copie de cet appareil s'il y en a une, sinon le programme et les scores sont
   * chargés depuis la base (autre appareil, table de marque). Renvoie false si le programme n'est pas publié.
   */
  async openForEntry(dbId: string): Promise<boolean> {
    const local = this.list().find((l) => l.dbTournamentId === dbId);
    if (local) {
      await this.open(local.id);
      return true;
    }
    const found = await this.remote.fetchPublic(dbId);
    if (!found) return false;
    await this.store.saveTournament(found.tournament);
    for (const e of found.events) await this.store.addEvent(found.tournament.id, e);
    await this.refresh();
    await this.open(found.tournament.id);
    return true;
  }

  /** Recharge le journal d'un tournoi publié ouvert en lecture seule. */
  async reloadPublic(): Promise<void> {
    const id = this.current()?.dbTournamentId;
    if (!id || !this.readOnly()) return;
    const found = await this.remote.fetchPublic(id);
    if (found) this.events.set(found.events);
  }

  /** Synchronise le tournoi ouvert avec la base : envoie les événements locaux, reçoit ceux des autres appareils. */
  async sync(): Promise<void> {
    if (this.syncing) {
      this.syncAgain = true;
      return;
    }
    this.syncing = true;
    try {
      do {
        this.syncAgain = false;
        await this.syncOnce();
      } while (this.syncAgain);
    } finally {
      this.syncing = false;
    }
  }

  private syncing = false;
  private syncAgain = false;

  /** Au retour du réseau ou de l'appli au premier plan, le tournoi ouvert envoie ses scores sans action de l'utilisateur. */
  private readonly autoSync = (() => {
    if (typeof window === 'undefined') return;
    const run = (): void => {
      void this.sync();
      void this.syncBackground();
    };
    // Nouvel essai régulier tant que des modifications attendent.
    setInterval(() => {
      if (this.pending() > 0 && !this.readOnly()) run();
    }, 20_000);
    window.addEventListener('online', run);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') run();
    });
  })();

  private async syncOnce(): Promise<void> {
    const t = this.current();
    if (!t?.dbTournamentId || this.readOnly()) return;
    const res = await this.remote.sync(t, this.events());
    this.syncMessage.set(res.error ?? '');
    if (!res.events) return;
    this.confirmed.update((c) => new Set([...c, ...res.events!.map((e) => e.id)]));
    for (const e of res.received) await this.store.addEvent(t.id, e);
    if (res.received.length > 0) this.events.set(res.events);
    await this.syncSignatures(t);
  }

  /**
   * Envoie les scores et signatures des autres tournois de l'appareil (récents) qui sont liés à la base : des scores saisis
   * hors ligne ne restent pas bloqués quand on rouvre l'appli sans rouvrir ce tournoi.
   */
  async syncBackground(): Promise<void> {
    if (this.backgroundRunning) return;
    this.backgroundRunning = true;
    try {
      const limit = new Date(Date.now() - 7 * 86_400_000).toISOString().slice(0, 10);
      for (const t of this.list()) {
        if (!t.dbTournamentId || t.id === this.current()?.id || t.date < limit) continue;
        const res = await this.remote.sync(t, await this.store.listEvents(t.id));
        if (!res.events) continue;
        for (const e of res.received) await this.store.addEvent(t.id, e);
        const sigs = await this.store.listSignatures(t.id);
        const sres = await this.remote.syncSignatures(t, sigs);
        const sent = new Set(sres.pushed);
        for (const sg of sigs.filter((x) => sent.has(x.id))) await this.store.saveSignature({ ...sg, synced: true });
        for (const sg of sres.received) await this.store.saveSignature(sg);
      }
    } finally {
      this.backgroundRunning = false;
    }
  }

  private backgroundRunning = false;

  private async syncSignatures(t: StoredTournament): Promise<void> {
    const res = await this.remote.syncSignatures(t, this.signatures());
    if (res.error) this.syncMessage.set(res.error);
    const sent = new Set(res.pushed);
    for (const s of this.signatures().filter((x) => sent.has(x.id))) await this.store.saveSignature({ ...s, synced: true });
    for (const s of res.received) await this.store.saveSignature(s);
    if (sent.size > 0 || res.received.length > 0) this.signatures.set(await this.store.listSignatures(t.id));
  }

  signatureOf(matchId: string, role: SignRole): StoredSignature | undefined {
    return this.signatures().find((s) => s.matchId === matchId && s.role === role);
  }

  /** Signature d'un match par un capitaine ou l'arbitre : le tracé reste privé, le journal reçoit seulement le repère « signé » avec le score signé. */
  async sign(matchId: string, role: SignRole, signature: Signature): Promise<string | null> {
    const t = this.current();
    if (!t || this.readOnly()) return 'Aucun tournoi ouvert.';
    const m = this.state()?.matches.find((x) => x.id === matchId);
    if (!m || m.homeScore === undefined || m.awayScore === undefined) return "Le score doit être saisi avant de signer le match.";
    const stored: StoredSignature = {
      id: signatureId(t.id, matchId, role), tournamentId: t.id, matchId, role, signature,
      score: { home: m.homeScore, away: m.awayScore }, signedAt: new Date().toISOString(), synced: false,
    };
    await this.store.saveSignature(stored);
    this.signatures.update((all) => [...all.filter((s) => s.id !== stored.id), stored]);
    await this.record({ type: 'match_signed', matchId, role, home: m.homeScore, away: m.awayScore });
    return null;
  }

  close(): void {
    this.readOnly.set(false);
    this.syncMessage.set('');
    this.signatures.set([]);
    this.current.set(null);
    this.events.set([]);
  }

  async remove(id: string): Promise<void> {
    await this.store.deleteTournament(id);
    await this.refresh();
  }

  /** Ajoute un événement au journal local puis met à jour l'état. */
  async record(event: DistributiveOmit<TournamentEvent, 'id' | 'at'>): Promise<void> {
    const t = this.current();
    if (!t || this.readOnly()) return;
    const full = { ...event, id: crypto.randomUUID(), at: new Date().toISOString() } as TournamentEvent;
    await this.store.addEvent(t.id, full);
    this.events.update((e) => [...e, full]);
    void this.sync();
  }

  enterScore(matchId: string, home: number, away: number): Promise<void> {
    return this.record({ type: 'score_entered', matchId, home, away });
  }
  clearScore(matchId: string): Promise<void> {
    return this.record({ type: 'score_cleared', matchId });
  }
  declareForfeit(matchId: string, side: Side): Promise<void> {
    return this.record({ type: 'forfeit_declared', matchId, side });
  }
  clearForfeit(matchId: string): Promise<void> {
    return this.record({ type: 'forfeit_cleared', matchId });
  }
  suddenDeath(matchId: string, side: Side): Promise<void> {
    return this.record({ type: 'sudden_death_won', matchId, side });
  }

  positionsOf(formatKey: string): string[] {
    return positions(programFor(formatKey));
  }
}

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
