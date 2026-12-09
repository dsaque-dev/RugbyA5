import { describe, expect, it } from 'vitest';
import { agendaLabel, saturdaysByMonth, toggleKind, type AgendaState } from './season-agenda-data';

const empty: AgendaState = { opens: [], ferias: [], final: '' };

describe('agenda de saison', () => {
  it('liste les samedis par mois', () => {
    const months = saturdaysByMonth('2026-09-01', '2026-10-31');
    expect(months.map((m) => m.label)).toEqual(['septembre 2026', 'octobre 2026']);
    expect(months[0]!.saturdays).toEqual(['2026-09-05', '2026-09-12', '2026-09-19', '2026-09-26']);
    expect(saturdaysByMonth('', '2026-10-31')).toEqual([]);
  });

  it('numérote dans l\'ordre du calendrier, quel que soit l\'ordre des clics', () => {
    let s = toggleKind(empty, '2026-10-10', 'open');
    s = toggleKind(s, '2026-09-26', 'open');
    s = toggleKind(s, '2026-11-14', 'feria');
    expect(s.opens).toEqual(['2026-09-26', '2026-10-10']);
    expect(agendaLabel(s, '2026-09-26')).toBe('D1');
    expect(agendaLabel(s, '2026-10-10')).toBe('D2');
    expect(agendaLabel(s, '2026-11-14')).toBe('F1');
    expect(agendaLabel(s, '2026-11-21')).toBe('');
  });

  it('un clic de plus retire la date ; changer de type la déplace ; la finale est unique', () => {
    let s = toggleKind(empty, '2026-09-26', 'open');
    s = toggleKind(s, '2026-09-26', 'open');
    expect(s.opens).toEqual([]);
    s = toggleKind(toggleKind(empty, '2026-09-26', 'open'), '2026-09-26', 'feria');
    expect(s).toEqual({ opens: [], ferias: ['2026-09-26'], final: '' });
    s = toggleKind(toggleKind(s, '2027-06-12', 'final'), '2027-06-19', 'final');
    expect(s.final).toBe('2027-06-19');
  });

  it('ignore un jour qui n\'est pas un samedi', () => {
    expect(toggleKind(empty, '2026-09-27', 'open')).toEqual(empty);
  });
});
