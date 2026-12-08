import { describe, expect, it } from 'vitest';
import { syncIndicator } from './sync-indicator';

describe('indicateur de synchronisation', () => {
  it('à jour quand rien n\'attend', () => {
    expect(syncIndicator('ok', 0)).toEqual({ tone: 'ok', text: '✓ À jour' });
  });
  it('en attente avec le nombre de modifications', () => {
    expect(syncIndicator('ok', 1).text).toBe('⏳ En attente · 1 modification à envoyer');
    expect(syncIndicator('idle', 3).text).toBe('⏳ Synchronisation… · 3 modifications à envoyer');
  });
  it('hors connexion, non connecté ou en échec : alerte, avec ce qui attend', () => {
    expect(syncIndicator('offline', 2)).toEqual({ tone: 'alert', text: '⚠ Hors connexion · 2 modifications à envoyer' });
    expect(syncIndicator('signedout', 0).text).toBe('⚠ Non connecté');
    expect(syncIndicator('error', 1).tone).toBe('alert');
  });
});
