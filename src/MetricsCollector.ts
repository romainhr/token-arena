import { ClaudeCodeProvider } from "./providers/ClaudeCodeProvider";
import { CopilotProvider, CursorProvider } from "./providers/StubProviders";
import { SessionMetric, ToolId, UsageProvider } from "./providers/types";

/**
 * Orquesta todos los UsageProvider disponibles y aplica el coeficiente de
 * normalización por herramienta. Devuelve métricas listas para el ScoreEngine.
 */
export class MetricsCollector {
  private readonly providers: UsageProvider[];

  constructor(providers?: UsageProvider[]) {
    this.providers = providers ?? [
      new ClaudeCodeProvider(),
      new CursorProvider(),
      new CopilotProvider(),
    ];
  }

  /** Devuelve qué herramientas tienen datos disponibles en esta máquina. */
  async availableTools(): Promise<ToolId[]> {
    const checks = await Promise.all(
      this.providers.map(async (p) => ((await p.isAvailable()) ? p.id : null))
    );
    return checks.filter((x): x is ToolId => x !== null);
  }

  /**
   * Recoge sesiones de todos los providers disponibles.
   * Aplica el coeficiente normalizando los tokens de cada herramienta.
   */
  async collect(): Promise<NormalizedSession[]> {
    const results: NormalizedSession[] = [];
    for (const provider of this.providers) {
      if (!(await provider.isAvailable())) {
        continue;
      }
      const sessions = await provider.poll().catch(() => [] as SessionMetric[]);
      for (const s of sessions) {
        const tokensRaw = s.inputTokens + s.outputTokens;
        results.push({
          ...s,
          tokensRaw,
          tokensNorm: Math.round(tokensRaw * provider.coefficient),
        });
      }
    }
    return results;
  }
}

export interface NormalizedSession extends SessionMetric {
  /** input + output sin normalizar. */
  tokensRaw: number;
  /** tokens tras aplicar el coeficiente de la herramienta. */
  tokensNorm: number;
}
