export type SyncStatus = 'idle' | 'syncing' | 'ok' | 'offline' | 'signedout' | 'error';

export interface SyncIndicator {
  /** ok : tout est parti ; wait : en cours ou en attente ; alert : problème à connaître. */
  tone: 'ok' | 'wait' | 'alert';
  text: string;
}

/** Indicateur de synchronisation affiché à l'utilisateur : ✓ à jour, ⏳ en attente, ⚠ hors ligne ou problème. */
export function syncIndicator(status: SyncStatus, pending: number): SyncIndicator {
  const waiting = pending > 0 ? ` · ${pending} modification${pending > 1 ? 's' : ''} à envoyer` : '';
  switch (status) {
    case 'ok':
      return pending > 0 ? { tone: 'wait', text: `⏳ En attente${waiting}` } : { tone: 'ok', text: '✓ À jour' };
    case 'offline':
      return { tone: 'alert', text: `⚠ Hors connexion${waiting}` };
    case 'signedout':
      return { tone: 'alert', text: `⚠ Non connecté${waiting}` };
    case 'error':
      return { tone: 'alert', text: `⚠ Envoi impossible pour l'instant${waiting}` };
    default:
      return { tone: 'wait', text: `⏳ Synchronisation…${waiting}` };
  }
}
