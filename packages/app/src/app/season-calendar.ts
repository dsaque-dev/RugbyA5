export interface SeasonDateRow {
  kind: 'open' | 'feria' | 'final';
  round_number: number;
  weekend_start: string;
}

export function isSaturday(iso: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) && new Date(`${iso}T12:00:00Z`).getUTCDay() === 6;
}

/** Libellé court d'une date du calendrier : D3 (open), F2 (féria), Finale. */
export function dateLabel(kind: string, round: number): string {
  return kind === 'open' ? `D${round}` : kind === 'feria' ? `F${round}` : 'Finale';
}

/**
 * Construit les lignes du calendrier d'une saison à partir des samedis saisis (un par date).
 * Renvoie les erreurs en français : date manquante, date hors de la saison, jour qui n'est pas un samedi, week-end utilisé deux fois.
 */
export function buildSeasonDates(opens: readonly string[], ferias: readonly string[], final: string, bounds?: { starts: string; ends: string }): { rows: SeasonDateRow[]; errors: string[] } {
  const rows: SeasonDateRow[] = [
    ...opens.map((d, i): SeasonDateRow => ({ kind: 'open', round_number: i + 1, weekend_start: d })),
    ...ferias.map((d, i): SeasonDateRow => ({ kind: 'feria', round_number: i + 1, weekend_start: d })),
  ];
  if (final) rows.push({ kind: 'final', round_number: 1, weekend_start: final });
  const errors: string[] = [];
  const seen = new Map<string, string>();
  for (const r of rows) {
    const label = dateLabel(r.kind, r.round_number);
    if (r.weekend_start && bounds?.starts && bounds.ends && (r.weekend_start < bounds.starts || r.weekend_start > bounds.ends)) {
      errors.push(`${label} : ${frDate(r.weekend_start)} est hors de la saison (du ${frDate(bounds.starts)} au ${frDate(bounds.ends)})`);
    }
    if (!r.weekend_start) errors.push(`${label} : date manquante`);
    else if (!isSaturday(r.weekend_start)) errors.push(`${label} : ${r.weekend_start} n'est pas un samedi`);
    else {
      const other = seen.get(r.weekend_start);
      if (other) errors.push(`${label} : même week-end que ${other}`);
      seen.set(r.weekend_start, label);
    }
  }
  return { rows, errors };
}

const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

/** Date en français : 2026-09-26 → « 26 sept. 2026 ». */
export function frDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[(m ?? 1) - 1]} ${y}`;
}

/** Week-end à partir du samedi : 2026-09-26 → « 26-27 sept. 2026 » (à cheval sur deux mois : « 31 oct.-1 nov. 2026 »). */
export function frWeekend(saturday: string): string {
  const sat = new Date(`${saturday}T12:00:00Z`);
  const sun = new Date(sat.getTime() + 86_400_000);
  const [y, m, d] = saturday.split('-').map(Number);
  const sd = sun.getUTCDate();
  const sm = sun.getUTCMonth();
  const sy = sun.getUTCFullYear();
  if (sm === (m ?? 1) - 1) return `${d}-${sd} ${MONTHS[sm]} ${y}`;
  return `${d} ${MONTHS[(m ?? 1) - 1]}-${sd} ${MONTHS[sm]} ${sy}`;
}
