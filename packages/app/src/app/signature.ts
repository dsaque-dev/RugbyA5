import { cleanSheet, type SheetCoach, type SheetPlayer, type SheetReferee } from './match-sheet';
/** Un tracé : suite de points [x, y] en pixels de la zone de dessin. */
export type Stroke = [number, number][];

/** Signature dessinée au doigt : les tracés et la taille de la zone où ils ont été dessinés. */
export interface Signature {
  strokes: Stroke[];
  width: number;
  height: number;
}

/** Signature du responsable sur la feuille d'équipe ; content_hash identifie le contenu signé. */
export interface SheetSignature extends Signature {
  signed_at: string;
  content_hash: string;
}

/** Ne garde que les points utiles : arrondis, sans répétition. Un tracé d'un seul point reste un point. */
export function simplifyStrokes(strokes: readonly Stroke[]): Stroke[] {
  return strokes
    .map((s) => {
      const out: Stroke = [];
      for (const [x, y] of s) {
        const p: [number, number] = [Math.round(x), Math.round(y)];
        const last = out[out.length - 1];
        if (!last || last[0] !== p[0] || last[1] !== p[1]) out.push(p);
      }
      return out;
    })
    .filter((s) => s.length > 0);
}

/** Une signature vide (rien de dessiné, ou un simple point) n'est pas acceptée. */
export function isSignatureValid(sig: Signature): boolean {
  const points = sig.strokes.reduce((n, s) => n + s.length, 0);
  return sig.width > 0 && sig.height > 0 && points >= 5;
}

/** Chemin SVG des tracés (une ligne par tracé ; un point isolé devient un petit trait). */
export function strokesToPath(strokes: readonly Stroke[]): string {
  return strokes
    .map((s) => {
      if (s.length === 0) return '';
      if (s.length === 1) return `M${s[0]![0]} ${s[0]![1]}l0.1 0.1`;
      return `M${s[0]![0]} ${s[0]![1]}` + s.slice(1).map(([x, y]) => `L${x} ${y}`).join('');
    })
    .join('');
}

/** Empreinte courte et stable d'un contenu (FNV-1a) : sert à savoir si ce qui est signé a changé. */
/** Signature d'une feuille enregistrée : absente, à jour, ou caduque (la feuille a changé depuis). */
export function sheetSignatureState(sheet: { players: SheetPlayer[]; referees: SheetReferee[]; coach: SheetCoach; signature?: SheetSignature | null }): 'none' | 'valid' | 'outdated' {
  if (!sheet.signature) return 'none';
  return sheet.signature.content_hash === contentHash(cleanSheet(sheet)) ? 'valid' : 'outdated';
}

export function contentHash(value: unknown): string {
  const text = JSON.stringify(value);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

/** Signatures valides d'un match : chaque rôle est « valid » quand sa signature correspond au score actuel. */
export type MatchSignatures = Partial<Record<'home' | 'away' | 'referee' | 'referee2', 'valid' | 'outdated'>>;

/**
 * Ce qu'il manque pour que le match soit signé : le capitaine de chaque équipe et au moins un des deux arbitres.
 * Une signature caduque (score modifié depuis) ne compte pas.
 */
export function missingSignatures(s: MatchSignatures): ('home' | 'away' | 'referee')[] {
  const missing: ('home' | 'away' | 'referee')[] = [];
  if (s.home !== 'valid') missing.push('home');
  if (s.away !== 'valid') missing.push('away');
  if (s.referee !== 'valid' && s.referee2 !== 'valid') missing.push('referee');
  return missing;
}
