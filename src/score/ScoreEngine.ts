import { NormalizedSession } from "../MetricsCollector";

export interface ScoreOptions {
  /** Tope diario de tokens normalizados que cuentan (anti "máquina quemando"). */
  dailyTokenCap: number;
}

export interface DailyScore {
  date: string;
  /** Score final del día tras factores de calidad y tope. */
  score: number;
  tokensNorm: number;
  sessions: number;
  breakdown: ScoreBreakdown;
}

export interface ScoreBreakdown {
  /** Tokens efectivos tras aplicar el tope diario. */
  cappedTokens: number;
  /** Factor de profundidad medio (sesiones con varios turnos puntúan más). */
  depthFactor: number;
  /** Factor de diversidad (penaliza muchas sesiones idénticas/triviales). */
  diversityFactor: number;
  /** Nota: en Fase 1 se añadirán señales de cambios en disco / código aplicado. */
  notes: string[];
}

/**
 * Calcula el Score de calidad a partir de sesiones normalizadas.
 *
 * Filosofía (DESIGN.md §3): el Score pondera VOLUMEN por señales de USO REAL,
 * de modo que quemar tokens en prompts triviales rinda poco. En la Fase 0 las
 * señales son las disponibles sin tocar contenido: profundidad de sesión y
 * diversidad. La Fase 1 añadirá líneas tocadas / código aplicado.
 */
export class ScoreEngine {
  constructor(private readonly options: ScoreOptions) {}

  /** Agrupa sesiones por día y devuelve el Score de cada día. */
  computeDaily(sessions: NormalizedSession[]): DailyScore[] {
    const byDate = new Map<string, NormalizedSession[]>();
    for (const s of sessions) {
      const bucket = byDate.get(s.date) ?? [];
      bucket.push(s);
      byDate.set(s.date, bucket);
    }

    const out: DailyScore[] = [];
    for (const [date, daySessions] of byDate) {
      out.push(this.scoreDay(date, daySessions));
    }
    return out.sort((a, b) => (a.date < b.date ? 1 : -1));
  }

  private scoreDay(date: string, daySessions: NormalizedSession[]): DailyScore {
    const tokensNorm = daySessions.reduce((acc, s) => acc + s.tokensNorm, 0);
    const cappedTokens = Math.min(tokensNorm, this.options.dailyTokenCap);

    const depthFactor = this.depthFactor(daySessions);
    const diversityFactor = this.diversityFactor(daySessions);

    const score = Math.round(cappedTokens * depthFactor * diversityFactor);

    const notes: string[] = [];
    if (tokensNorm > this.options.dailyTokenCap) {
      notes.push(`Tope diario aplicado (${this.options.dailyTokenCap.toLocaleString()} tokens).`);
    }
    if (depthFactor < 1) {
      notes.push("Muchas sesiones de un solo turno: factor de profundidad reducido.");
    }
    if (diversityFactor < 1) {
      notes.push("Volumen concentrado en pocas sesiones cortas: diversidad reducida.");
    }

    return {
      date,
      score,
      tokensNorm,
      sessions: daySessions.length,
      breakdown: { cappedTokens, depthFactor, diversityFactor, notes },
    };
  }

  /**
   * Factor de profundidad ∈ [0.5 .. 1.2]. Sesiones con varios turnos reflejan
   * trabajo real iterativo; ráfagas de un solo mensaje puntúan menos.
   */
  private depthFactor(sessions: NormalizedSession[]): number {
    const avgMessages =
      sessions.reduce((acc, s) => acc + s.messageCount, 0) / Math.max(sessions.length, 1);
    if (avgMessages >= 8) return 1.2;
    if (avgMessages >= 4) return 1.0;
    if (avgMessages >= 2) return 0.8;
    return 0.5;
  }

  /**
   * Factor de diversidad ∈ [0.6 .. 1.0]. Penaliza concentrar todo el volumen
   * en una sola sesión enorme (posible bucle automatizado).
   */
  private diversityFactor(sessions: NormalizedSession[]): number {
    if (sessions.length >= 3) return 1.0;
    if (sessions.length === 2) return 0.85;
    return 0.6;
  }
}
