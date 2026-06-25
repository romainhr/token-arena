import { DailyScore } from "./score/ScoreEngine";

/**
 * Cliente de sincronización con el backend.
 *
 * Fase 0: stub. Si `serverUrl` está vacío -> modo offline (solo se calcula y
 * muestra en local). Cuando exista backend, enviará SOLO agregados firmados
 * (DESIGN.md §5): nunca contenido de prompts ni código.
 */
export interface SyncPayload {
  teamCode: string;
  /** Identificador anónimo y estable del dispositivo. */
  deviceId: string;
  /** Nombre a mostrar en el leaderboard (no es contenido sensible). */
  displayName?: string;
  scores: DailyScore[];
}

export class SyncClient {
  constructor(
    private readonly serverUrl: string,
    private readonly deviceId: string,
    private readonly displayName?: string
  ) {}

  get isOffline(): boolean {
    return !this.serverUrl;
  }

  /** Devuelve el userId asignado por el backend, o null si offline/error. */
  async sync(teamCode: string, scores: DailyScore[]): Promise<string | null> {
    if (this.isOffline || !teamCode) {
      return null; // modo offline: no se envía nada
    }
    const payload: SyncPayload = {
      teamCode,
      deviceId: this.deviceId,
      displayName: this.displayName,
      scores,
    };
    try {
      const res = await fetch(`${this.serverUrl.replace(/\/$/, "")}/v1/sync`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        return null;
      }
      const data = (await res.json()) as { userId?: string };
      return data.userId ?? null;
    } catch {
      // Los fallos de red son silenciosos; la cola/retry llega más adelante.
      return null;
    }
  }
}
