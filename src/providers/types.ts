/**
 * Tipos compartidos para la medición de uso de IA.
 *
 * Principio de privacidad: estas estructuras NUNCA contienen contenido de
 * prompts, respuestas del modelo, ni código. Solo conteos y metadatos mínimos.
 */

export type ToolId = "claude-code" | "cursor" | "copilot";

/** Una sesión de uso de IA, ya agregada (sin contenido). */
export interface SessionMetric {
  /** Identificador estable de la sesión (p.ej. nombre del archivo de transcript). */
  sessionId: string;
  /** Herramienta que originó la sesión. */
  tool: ToolId;
  /** Día al que se imputa (YYYY-MM-DD, zona local). */
  date: string;
  /** Tokens de entrada agregados de la sesión. */
  inputTokens: number;
  /** Tokens de salida agregados de la sesión. */
  outputTokens: number;
  /** Número de mensajes/turnos en la sesión (señal de profundidad). */
  messageCount: number;
  /** Timestamp del primer evento (ms epoch). */
  firstEventAt: number;
  /** Timestamp del último evento (ms epoch). */
  lastEventAt: number;
}

/**
 * Interfaz común para leer uso de IA de distintas herramientas.
 * Cada herramienta implementa su propio adaptador detrás de esta interfaz.
 */
export interface UsageProvider {
  readonly id: ToolId;
  /**
   * Coeficiente de normalización entre herramientas. 1 token de Claude Code
   * no equivale a 1 "token" estimado de Copilot; este factor homogeneiza.
   */
  readonly coefficient: number;
  /** Indica si la fuente de datos está disponible en esta máquina. */
  isAvailable(): Promise<boolean>;
  /** Devuelve las sesiones detectadas (solo agregados). */
  poll(): Promise<SessionMetric[]>;
}
