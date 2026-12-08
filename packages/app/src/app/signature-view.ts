import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { strokesToPath, type Signature } from './signature';

/** Affiche une signature enregistrée. */
@Component({
  selector: 'app-signature-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg class="signature-view" [attr.viewBox]="'0 0 ' + signature().width + ' ' + signature().height" role="img" [attr.aria-label]="label()">
      <path [attr.d]="path()" fill="none" stroke="#002348" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
  `,
})
export class SignatureView {
  readonly signature = input.required<Signature>();
  readonly label = input('Signature');
  protected readonly path = computed(() => strokesToPath(this.signature().strokes));
}
