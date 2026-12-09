import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { agendaLabel, kindOf, saturdaysByMonth, toggleKind, type AgendaKind, type AgendaState } from './season-agenda-data';

/** Calendrier de la saison : on choisit un type (Open, Féria, Finale) puis on clique les samedis ; D1…Dn et F1…Fn se numérotent seuls. */
@Component({
  selector: 'app-season-agenda',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (months().length === 0) {
      <p class="muted">Renseigne le début et la fin de la saison pour afficher le calendrier.</p>
    } @else {
      <div class="tabs agenda-kinds" role="radiogroup" aria-label="Type de date">
        @for (k of kinds; track k.kind) {
          <button type="button" role="radio" [attr.aria-checked]="kind() === k.kind" [class.active]="kind() === k.kind" (click)="kind.set(k.kind)">{{ k.label }}</button>
        }
      </div>
      <p class="muted">Clique les samedis du type choisi ; un second clic retire la date.</p>
      @for (m of months(); track m.key) {
        <h5>{{ m.label }}</h5>
        <div class="agenda-month">
          @for (d of m.saturdays; track d) {
            <button type="button" class="agenda-day" [attr.data-kind]="kindOf(d)" [attr.aria-label]="d + ' ' + label(d)" (click)="toggle(d)">
              <span>{{ d.slice(8) }}</span><small>{{ label(d) }}</small>
            </button>
          }
        </div>
      }
    }
  `,
})
export class SeasonAgenda {
  readonly starts = input.required<string>();
  readonly ends = input.required<string>();
  readonly opens = input.required<string[]>();
  readonly ferias = input.required<string[]>();
  readonly final = input.required<string>();
  readonly changed = output<AgendaState>();

  protected readonly kind = signal<AgendaKind>('open');
  protected readonly kinds: { kind: AgendaKind; label: string }[] = [
    { kind: 'open', label: 'Open' },
    { kind: 'feria', label: 'Féria' },
    { kind: 'final', label: 'Finale' },
  ];
  protected readonly months = computed(() => saturdaysByMonth(this.starts(), this.ends()));
  private readonly state = computed<AgendaState>(() => ({ opens: this.opens().filter(Boolean), ferias: this.ferias().filter(Boolean), final: this.final() }));

  protected kindOf(d: string): AgendaKind | null {
    return kindOf(this.state(), d);
  }

  protected label(d: string): string {
    return agendaLabel(this.state(), d);
  }

  protected toggle(d: string): void {
    this.changed.emit(toggleKind(this.state(), d, this.kind()));
  }
}
