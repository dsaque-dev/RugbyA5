import { ChangeDetectionStrategy, Component, ElementRef, input, output, signal, viewChild } from '@angular/core';
import { isSignatureValid, simplifyStrokes, type Signature, type Stroke } from './signature';

const WIDTH = 320;
const HEIGHT = 140;

/** Zone pour signer au doigt ou au stylet. Valider renvoie les tracés ; rien n'est enregistré ici. */
@Component({
  selector: 'app-signature-pad',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p class="muted">{{ label() }}</p>
    <canvas #pad class="signature-pad" [attr.width]="width" [attr.height]="height"
      (pointerdown)="down($event)" (pointermove)="move($event)" (pointerup)="up($event)" (pointercancel)="up($event)" (pointerleave)="up($event)"></canvas>
    @if (error()) { <p class="warn">{{ error() }}</p> }
    <button type="button" class="primary" (click)="confirm()">Valider la signature</button>
    <button type="button" (click)="clear()">Effacer</button>
    <button type="button" class="link" (click)="cancelled.emit()">Annuler</button>
  `,
})
export class SignaturePad {
  /** Qui signe, par exemple « Capitaine Funky Five Bears ». */
  readonly label = input('Signature');
  readonly signed = output<Signature>();
  readonly cancelled = output<void>();

  protected readonly width = WIDTH;
  protected readonly height = HEIGHT;
  protected readonly error = signal('');
  private readonly pad = viewChild.required<ElementRef<HTMLCanvasElement>>('pad');
  private strokes: Stroke[] = [];
  private current: Stroke | null = null;

  private point(e: PointerEvent): [number, number] {
    const rect = this.pad().nativeElement.getBoundingClientRect();
    return [((e.clientX - rect.left) / rect.width) * WIDTH, ((e.clientY - rect.top) / rect.height) * HEIGHT];
  }

  protected down(e: PointerEvent): void {
    e.preventDefault();
    this.pad().nativeElement.setPointerCapture?.(e.pointerId);
    this.current = [this.point(e)];
    this.strokes.push(this.current);
    this.error.set('');
    this.draw();
  }

  protected move(e: PointerEvent): void {
    if (!this.current) return;
    e.preventDefault();
    this.current.push(this.point(e));
    this.draw();
  }

  protected up(e: PointerEvent): void {
    if (!this.current) return;
    e.preventDefault();
    this.current = null;
  }

  protected clear(): void {
    this.strokes = [];
    this.current = null;
    this.error.set('');
    this.draw();
  }

  protected confirm(): void {
    const sig: Signature = { strokes: simplifyStrokes(this.strokes), width: WIDTH, height: HEIGHT };
    if (!isSignatureValid(sig)) {
      this.error.set('Dessine ta signature dans la zone avant de valider.');
      return;
    }
    this.signed.emit(sig);
  }

  private draw(): void {
    const ctx = this.pad().nativeElement.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#002348';
    for (const s of this.strokes) {
      ctx.beginPath();
      s.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      if (s.length === 1) ctx.lineTo(s[0]![0] + 0.1, s[0]![1] + 0.1);
      ctx.stroke();
    }
  }
}
