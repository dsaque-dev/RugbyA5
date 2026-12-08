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
 * Renvoie les erreurs en français : date manquante, jour qui n'est pas un samedi, week-end utilisé deux fois.
 */
export function buildSeasonDates(opens: readonly string[], ferias: readonly string[], final: string): { rows: SeasonDateRow[]; errors: string[] } {
  const rows: SeasonDateRow[] = [
    ...opens.map((d, i): SeasonDateRow => ({ kind: 'open', round_number: i + 1, weekend_start: d })),
    ...ferias.map((d, i): SeasonDateRow => ({ kind: 'feria', round_number: i + 1, weekend_start: d })),
  ];
  if (final) rows.push({ kind: 'final', round_number: 1, weekend_start: final });
  const errors: string[] = [];
  const seen = new Map<string, string>();
  for (const r of rows) {
    const label = dateLabel(r.kind, r.round_number);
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
