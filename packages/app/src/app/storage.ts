import type { SignRole, TournamentEvent } from '@rugby-a5/tournament';
import type { Signature } from './signature';

/** Configuration enregistrée d'un tournoi (sérialisable ; le programme est reconstruit depuis la clé de format). */
export interface StoredTournament {
  id: string;
  name: string;
  date: string;
  /** Catégorie de l'open (absente en féria). */
  category?: string;
  /** Date du calendrier (« D3 », « F2 »), saison (« 2026/2027 ») et club organisateur, pour l'en-tête de la feuille de programme. */
  dateLabel?: string;
  season?: string;
  host?: string;
  /** Tournoi correspondant dans la base (calendrier) : permet de synchroniser le journal et de le publier. */
  dbTournamentId?: string;
  formatKey: string;
  assignment: Record<string, string>;
  teams: { id: string; name: string; category?: string; club?: string; clubCode?: string; /** Équipe de la base (inscriptions, classement régional). */ dbTeamId?: string }[];
  halfMinutes: number;
  transitionMinutes: number;
  startMinutes: number;
  /** Graine du tirage au sort, pour rejouer la composition des poules. */
  seed: number;
  createdAt: string;
}

/** Signature d'un match (capitaine ou arbitre), gardée sur l'appareil puis envoyée à la ligue : jamais publique. */
export interface StoredSignature {
  /** `${tournoi}:${match}:${rôle}` : une signature par signataire et par match, remplaçable. */
  id: string;
  tournamentId: string;
  matchId: string;
  role: SignRole;
  signature: Signature;
  /** Score au moment de la signature. */
  score: { home: number; away: number };
  signedAt: string;
  /** Envoyée à la base. */
  synced: boolean;
}

export const signatureId = (tournamentId: string, matchId: string, role: SignRole): string => `${tournamentId}:${matchId}:${role}`;

export interface StoredEvent {
  tournamentId: string;
  event: TournamentEvent;
}

const DB_NAME = 'rugby-a5';
const DB_VERSION = 2;

/** Stockage local (IndexedDB) : fonctionne sans réseau, sert de source de vérité sur l'appareil. */
export class LocalStore {
  private db: Promise<IDBDatabase> | undefined;

  constructor(private readonly factory: IDBFactory = indexedDB) {}

  private open(): Promise<IDBDatabase> {
    this.db ??= new Promise((resolve, reject) => {
      const req = this.factory.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('tournaments')) db.createObjectStore('tournaments', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('events')) {
          const events = db.createObjectStore('events', { keyPath: 'event.id' });
          events.createIndex('byTournament', 'tournamentId');
        }
        if (!db.objectStoreNames.contains('signatures')) {
          const signatures = db.createObjectStore('signatures', { keyPath: 'id' });
          signatures.createIndex('byTournament', 'tournamentId');
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return this.db;
  }

  private async run<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(store, mode);
      const req = fn(tx.objectStore(store));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  }

  saveTournament(t: StoredTournament): Promise<unknown> {
    return this.run('tournaments', 'readwrite', (s) => s.put(t));
  }

  async listTournaments(): Promise<StoredTournament[]> {
    const all = await this.run<StoredTournament[]>('tournaments', 'readonly', (s) => s.getAll());
    return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  getTournament(id: string): Promise<StoredTournament | undefined> {
    return this.run<StoredTournament | undefined>('tournaments', 'readonly', (s) => s.get(id));
  }

  addEvent(tournamentId: string, event: TournamentEvent): Promise<unknown> {
    const stored: StoredEvent = { tournamentId, event };
    return this.run('events', 'readwrite', (s) => s.put(stored));
  }

  async listEvents(tournamentId: string): Promise<TournamentEvent[]> {
    const all = await this.run<StoredEvent[]>('events', 'readonly', (s) => s.index('byTournament').getAll(tournamentId));
    return all.map((e) => e.event).sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id));
  }

  saveSignature(s: StoredSignature): Promise<unknown> {
    return this.run('signatures', 'readwrite', (st) => st.put(s));
  }

  listSignatures(tournamentId: string): Promise<StoredSignature[]> {
    return this.run<StoredSignature[]>('signatures', 'readonly', (st) => st.index('byTournament').getAll(tournamentId));
  }

  async deleteTournament(id: string): Promise<void> {
    for (const sg of await this.listSignatures(id)) await this.run('signatures', 'readwrite', (st) => st.delete(sg.id));
    const events = await this.listEvents(id);
    await this.run('tournaments', 'readwrite', (s) => s.delete(id));
    for (const e of events) await this.run('events', 'readwrite', (s) => s.delete(e.id));
  }
}
