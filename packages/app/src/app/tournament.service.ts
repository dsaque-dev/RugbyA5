import { Injectable, computed, signal } from '@angular/core';
import { positions, type CategoryCode, type Side } from '@rugby-a5/rules';
import { projectTournament, type TournamentEvent, type TournamentSetup, type TournamentState } from '@rugby-a5/tournament';
import { programFor, rulesFor } from './formats';
import { LocalStore, type StoredTournament } from './storage';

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
  readonly list = signal<StoredTournament[]>([]);
  readonly current = signal<StoredTournament | null>(null);
  private readonly events = signal<TournamentEvent[]>([]);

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
  }

  async open(id: string): Promise<void> {
    const t = await this.store.getTournament(id);
    if (!t) return;
    this.events.set(await this.store.listEvents(id));
    this.current.set(t);
  }

  close(): void {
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
    if (!t) return;
    const full = { ...event, id: crypto.randomUUID(), at: new Date().toISOString() } as TournamentEvent;
    await this.store.addEvent(t.id, full);
    this.events.update((e) => [...e, full]);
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
