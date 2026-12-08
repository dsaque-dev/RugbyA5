import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, input, output, signal, untracked } from '@angular/core';
import { projectTournament } from '@rugby-a5/tournament';
import type { PublicTournamentRow } from './account.service';
import { formatTime } from './formats';
import { liveSummary, type LiveSummary } from './home';
import { toSetup } from './tournament.service';
import { TournamentSync } from './tournament-sync';

interface LiveCard {
  id: string;
  title: string;
  summary: LiveSummary;
}

/** Scores en direct des tournois du jour : derniers résultats et prochains matchs, actualisés toutes les 30 secondes. */
@Component({
  selector: 'app-live-scores',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (c of cards(); track c.id) {
      <button type="button" class="card live" (click)="open.emit(c.id)">
        <strong>{{ c.title }} · en direct</strong>
        @for (r of c.summary.results; track r) { <span>{{ r }}</span> }
        @for (n of c.summary.next; track n) { <span class="muted">Prochain : {{ n }}</span> }
        @if (c.summary.results.length === 0 && c.summary.next.length === 0) { <span class="muted">Pas encore de match.</span> }
      </button>
    }
  `,
})
export class LiveScores {
  readonly tournaments = input.required<PublicTournamentRow[]>();
  readonly open = output<string>();
  private readonly sync = inject(TournamentSync);
  protected readonly cards = signal<LiveCard[]>([]);

  constructor() {
    effect(() => {
      this.tournaments();
      untracked(() => void this.load());
    });
    const timer = setInterval(() => void this.load(), 30_000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  private async load(): Promise<void> {
    const cards: LiveCard[] = [];
    for (const t of this.tournaments()) {
      const found = await this.sync.fetchPublic(t.id).catch(() => null);
      if (!found) continue;
      const state = projectTournament(toSetup(found.tournament), found.events);
      const names = new Map(found.tournament.teams.map((x) => [x.id, x.name]));
      cards.push({ id: t.id, title: found.tournament.name, summary: liveSummary(state.matches, (id) => (id ? (names.get(id) ?? id) : '?'), formatTime) });
    }
    this.cards.set(cards);
  }
}
