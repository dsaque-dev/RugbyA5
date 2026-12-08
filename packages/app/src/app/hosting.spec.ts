import { describe, expect, it } from 'vitest';
import { currentSeason, defaultStart, wishLabel, defaultFormat, existingTournament, hostedTournamentName, offersOpen, weekendDay } from './hosting';

describe('candidatures pour accueillir un tournoi', () => {
  const tournaments = [
    { id: 'a', category: 'OPEN_M', season_date_id: 'd5' },
    { id: 'b', category: null, season_date_id: 'f3' },
  ];

  it('retrouve le tournoi déjà créé pour la même date et catégorie', () => {
    expect(existingTournament(tournaments, { season_date_id: 'd5', category: 'OPEN_M' })?.id).toBe('a');
    expect(existingTournament(tournaments, { season_date_id: 'f3', category: null })?.id).toBe('b');
    expect(existingTournament(tournaments, { season_date_id: 'd5', category: 'MIXTE' })).toBeUndefined();
  });

  it('nomme le tournoi comme le calendrier', () => {
    expect(hostedTournamentName('open', 5, 'OPEN_M')).toBe('D5 Open masculin');
    expect(hostedTournamentName('feria', 3, null)).toBe('F3 Féria');
  });

  it('calcule le dimanche du week-end', () => {
    expect(weekendDay('2026-12-12', 'saturday')).toBe('2026-12-12');
    expect(weekendDay('2026-12-12', 'sunday')).toBe('2026-12-13');
    expect(weekendDay('2026-12-26', 'sunday')).toBe('2026-12-27');
  });

  it('format par défaut selon le type de date', () => {
    expect(defaultFormat('feria')).toEqual({ format_key: 'feria-12', max_teams: 12 });
    expect(defaultFormat('open')).toEqual({ format_key: 'open-8-1t', max_teams: 8 });
  });

  it('candidatures ouvertes jusqu\'à la date limite incluse', () => {
    expect(offersOpen('2026-09-30', '2026-09-30')).toBe(true);
    expect(offersOpen('2026-09-30', '2026-10-01')).toBe(false);
    expect(offersOpen(null, '2026-09-01')).toBe(false);
  });

  it('affiche le souhait de jour et de demi-journée', () => {
    expect(wishLabel('sunday', 'morning')).toBe('Dimanche matin');
    expect(wishLabel('saturday', null)).toBe('Samedi');
    expect(wishLabel(null, 'afternoon')).toBe('Après-midi');
    expect(wishLabel(null, null)).toBe('—');
  });
});

describe('saison à gérer', () => {
  const seasons = [
    { id: 'b', starts_on: '2027-09-01', ends_on: '2028-06-30' },
    { id: 'a', starts_on: '2026-09-01', ends_on: '2027-06-30' },
  ];
  it('la saison en cours, même quand la suivante est déjà créée', () => {
    expect(currentSeason(seasons, '2026-12-08')?.id).toBe('a');
    expect(currentSeason(seasons, '2027-10-01')?.id).toBe('b');
  });
  it("entre deux saisons : la prochaine ; après la dernière : la dernière ; sans saison : rien", () => {
    expect(currentSeason(seasons, '2027-07-15')?.id).toBe('b');
    expect(currentSeason(seasons, '2029-01-01')?.id).toBe('b');
    expect(currentSeason([], '2026-12-08')).toBeNull();
  });
  it('premier match : 14h l\'après-midi, 9h45 sinon', () => {
    expect(defaultStart('afternoon')).toBe('14:00');
    expect(defaultStart('morning')).toBe('09:45');
    expect(defaultStart(undefined)).toBe('09:45');
  });
});
