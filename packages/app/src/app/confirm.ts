import { ChangeDetectionStrategy, Component, inject, Injectable, signal } from '@angular/core';

export interface ConfirmRequest {
  message: string;
  okLabel: string;
  danger: boolean;
  info: boolean;
  resolve: (ok: boolean) => void;
}

/** Confirmation dans l'appli (à la place des boîtes du navigateur) : `await confirm.ask(...)` rend true si l'utilisateur confirme. */
@Injectable({ providedIn: 'root' })
export class ConfirmService {
  readonly request = signal<ConfirmRequest | null>(null);

  ask(message: string, okLabel = 'Confirmer', danger = false): Promise<boolean> {
    return new Promise((resolve) => this.request.set({ message, okLabel, danger, info: false, resolve }));
  }

  /** Simple message à acquitter. */
  info(message: string): Promise<boolean> {
    return new Promise((resolve) => this.request.set({ message, okLabel: 'OK', danger: false, info: true, resolve }));
  }

  answer(ok: boolean): void {
    const r = this.request();
    this.request.set(null);
    r?.resolve(ok);
  }
}

@Component({
  selector: 'app-confirm-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (svc.request(); as r) {
      <div class="overlay" (click)="svc.answer(false)">
        <div class="dialog" role="alertdialog" aria-modal="true" (click)="$event.stopPropagation()" (keydown.escape)="svc.answer(false)">
          <p>{{ r.message }}</p>
          <div class="actions">
            @if (!r.info) { <button type="button" (click)="svc.answer(false)">Annuler</button> }
            <button type="button" [class.primary]="!r.danger" [class.danger-btn]="r.danger" (click)="svc.answer(true)">{{ r.okLabel }}</button>
          </div>
        </div>
      </div>
    }
  `,
})
export class ConfirmDialog {
  protected readonly svc = inject(ConfirmService);
}
