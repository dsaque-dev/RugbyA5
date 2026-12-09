import { dateLabel, isSaturday } from './season-calendar';

export type AgendaKind = 'open' | 'feria' | 'final';

export interface AgendaState {
  opens: string[];
  ferias: string[];
  final: string;
}

const MONTH_NAMES = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

/** Les samedis de la saison, regroupés par mois (ordre chronologique). Vide tant que les bornes ne sont pas valides. */
export function saturdaysByMonth(starts: string, ends: string): { key: string; label: string; saturdays: string[] }[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(starts) || !/^\d{4}-\d{2}-\d{2}$/.test(ends) || starts > ends) return [];
  const out = new Map<string, { key: string; label: string; saturdays: string[] }>();
  const d = new Date(`${starts}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + ((6 - d.getUTCDay() + 7) % 7));
  for (; d.toISOString().slice(0, 10) <= ends; d.setUTCDate(d.getUTCDate() + 7)) {
    const iso = d.toISOString().slice(0, 10);
    const key = iso.slice(0, 7);
    const month = out.get(key) ?? { key, label: `${MONTH_NAMES[d.getUTCMonth()]} ${d.getUTCFullYear()}`, saturdays: [] };
    month.saturdays.push(iso);
    out.set(key, month);
  }
  return [...out.values()];
}

export function kindOf(state: AgendaState, date: string): AgendaKind | null {
  if (state.opens.includes(date)) return 'open';
  if (state.ferias.includes(date)) return 'feria';
  return state.final === date ? 'final' : null;
}

/**
 * Clic sur un samedi avec un type choisi : le samedi prend ce type, ou le perd s'il l'avait déjà. Un samedi n'a qu'un type,
 * la finale est unique ; les dates restent classées, ce qui numérote D1…Dn et F1…Fn dans l'ordre du calendrier.
 */
export function toggleKind(state: AgendaState, date: string, kind: AgendaKind): AgendaState {
  if (!isSaturday(date)) return state;
  const had = kindOf(state, date);
  const next: AgendaState = { opens: state.opens.filter((d) => d !== date), ferias: state.ferias.filter((d) => d !== date), final: state.final === date ? '' : state.final };
  if (had === kind) return next;
  if (kind === 'open') next.opens = [...next.opens, date].sort();
  else if (kind === 'feria') next.ferias = [...next.ferias, date].sort();
  else next.final = date;
  return next;
}

/** Libellé de la date dans le calendrier (D3, F2, Finale), ou chaîne vide. */
export function agendaLabel(state: AgendaState, date: string): string {
  const kind = kindOf(state, date);
  if (kind === 'open') return dateLabel('open', state.opens.indexOf(date) + 1);
  if (kind === 'feria') return dateLabel('feria', state.ferias.indexOf(date) + 1);
  return kind === 'final' ? dateLabel('final', 1) : '';
}
