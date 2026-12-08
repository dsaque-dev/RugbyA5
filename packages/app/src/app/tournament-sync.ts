import { inject, Injectable, signal } from '@angular/core';
import type { TournamentEvent } from '@rugby-a5/tournament';
import { SUPABASE_CLIENT } from './account.service';
import type { SignRole } from '@rugby-a5/tournament';
import { signatureId, type StoredSignature, type StoredTournament } from './storage';

/** Réunit deux journaux : chaque événement (identifié par son id) une seule fois, dans l'ordre chronologique. */
export function mergeEvents(local: readonly TournamentEvent[], remote: readonly TournamentEvent[]): TournamentEvent[] {
  const byId = new Map<string, TournamentEvent>();
  for (const e of [...local, ...remote]) if (!byId.has(e.id)) byId.set(e.id, e);
  return [...byId.values()].sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id));
}

export interface SyncResult {
  /** Journal complet après synchronisation ; null si la synchronisation n'a pas eu lieu. */
  events: TournamentEvent[] | null;
  /** Événements reçus qui n'étaient pas encore sur l'appareil. */
  received: TournamentEvent[];
  error: string | null;
}

export interface SignatureSyncResult {
  /** Identifiants des signatures envoyées. */
  pushed: string[];
  /** Signatures reçues des autres appareils (à garder sur celui-ci). */
  received: StoredSignature[];
  error: string | null;
}

interface RemoteSignature {
  match_id: string;
  role: SignRole;
  strokes: [number, number][][];
  width: number;
  height: number;
  score_home: number;
  score_away: number;
  signed_at: string;
}

/** Tournoi publié lisible par tous : configuration et journal. */
export interface PublicTournament {
  tournament: StoredTournament;
  events: TournamentEvent[];
}

/** Synchronisation du journal d'un tournoi avec Supabase : l'appareil reste la source de vérité hors ligne. */
@Injectable({ providedIn: 'root' })
export class TournamentSync {
  private readonly client = inject(SUPABASE_CLIENT);
  /** État affiché dans la vue du tournoi. */
  readonly status = signal<'idle' | 'syncing' | 'ok' | 'offline' | 'signedout' | 'error'>('idle');

  /** Envoie les événements manquants, publie la configuration (administrateur ou organisateur) et reçoit ceux des autres appareils. */
  async sync(t: StoredTournament, local: readonly TournamentEvent[]): Promise<SyncResult> {
    const dbId = t.dbTournamentId;
    if (!dbId) return { events: null, received: [], error: null };
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      this.status.set('offline');
      return { events: null, received: [], error: null };
    }
    this.status.set('syncing');
    try {
      const session = (await this.client.auth.getSession()).data.session;
      if (!session) {
        this.status.set('signedout');
        return { events: null, received: [], error: 'Connecte-toi pour synchroniser ce tournoi.' };
      }
      const remote = await this.client.from('tournament_events').select('event').eq('tournament_id', dbId).order('at');
      if (remote.error) return this.fail(remote.error.message);
      const remoteEvents = ((remote.data ?? []) as { event: TournamentEvent }[]).map((r) => r.event);
      const known = new Set(remoteEvents.map((e) => e.id));
      const toSend = local.filter((e) => !known.has(e.id));
      if (toSend.length > 0) {
        const sent = await this.client.from('tournament_events').upsert(
          toSend.map((e) => ({ id: e.id, tournament_id: dbId, event: e, at: e.at })),
          { onConflict: 'id', ignoreDuplicates: true },
        );
        if (sent.error) return this.fail(sent.error.message);
      }
      // La table de marque n'a pas le droit de modifier le tournoi : sans effet pour elle.
      await this.client.from('tournaments').update({ setup: t, format_key: t.formatKey, start_minutes: t.startMinutes }).eq('id', dbId);
      const localIds = new Set(local.map((e) => e.id));
      this.status.set('ok');
      return { events: mergeEvents(local, remoteEvents), received: remoteEvents.filter((e) => !localIds.has(e.id)), error: null };
    } catch (e) {
      return this.fail((e as Error).message);
    }
  }

  /**
   * Signatures de match (privées) : envoie celles qui ne sont pas encore parties, reçoit celles des autres appareils
   * (la plus récente l'emporte). Seuls l'administrateur, l'organisateur et la table de marque y ont accès.
   */
  async syncSignatures(t: StoredTournament, local: readonly StoredSignature[]): Promise<SignatureSyncResult> {
    const dbId = t.dbTournamentId;
    if (!dbId) return { pushed: [], received: [], error: null };
    try {
      const toSend = local.filter((s) => !s.synced);
      if (toSend.length > 0) {
        const sent = await this.client.from('match_signatures').upsert(
          toSend.map((s) => ({
            tournament_id: dbId, match_id: s.matchId, role: s.role, strokes: s.signature.strokes, width: s.signature.width, height: s.signature.height,
            score_home: s.score.home, score_away: s.score.away, signed_at: s.signedAt,
          })),
          { onConflict: 'tournament_id,match_id,role' },
        );
        if (sent.error) return { pushed: [], received: [], error: sent.error.message };
      }
      const remote = await this.client.from('match_signatures').select('match_id, role, strokes, width, height, score_home, score_away, signed_at').eq('tournament_id', dbId);
      if (remote.error) return { pushed: toSend.map((s) => s.id), received: [], error: remote.error.message };
      const mine = new Map(local.map((s) => [s.id, s]));
      const received: StoredSignature[] = [];
      for (const r of (remote.data ?? []) as RemoteSignature[]) {
        const id = signatureId(t.id, r.match_id, r.role);
        const have = mine.get(id);
        if (have && have.signedAt >= r.signed_at) continue;
        received.push({
          id, tournamentId: t.id, matchId: r.match_id, role: r.role,
          signature: { strokes: r.strokes, width: r.width, height: r.height }, score: { home: r.score_home, away: r.score_away }, signedAt: r.signed_at, synced: true,
        });
      }
      return { pushed: toSend.map((s) => s.id), received, error: null };
    } catch (e) {
      return { pushed: [], received: [], error: (e as Error).message };
    }
  }

  /** Tournoi publié : configuration et journal, sans compte. Null si le programme n'est pas encore publié. */
  async fetchPublic(dbId: string): Promise<PublicTournament | null> {
    const row = await this.client.from('tournaments').select('id, setup').eq('id', dbId).maybeSingle();
    const setup = (row.data as { id: string; setup: StoredTournament | null } | null)?.setup;
    if (!setup) return null;
    const events = await this.client.from('tournament_events').select('event').eq('tournament_id', dbId).order('at');
    return { tournament: { ...setup, id: dbId, dbTournamentId: dbId }, events: mergeEvents([], ((events.data ?? []) as { event: TournamentEvent }[]).map((r) => r.event)) };
  }

  private fail(message: string): SyncResult {
    this.status.set('error');
    return { events: null, received: [], error: message };
  }
}
