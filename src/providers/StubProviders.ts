import { SessionMetric, ToolId, UsageProvider } from "./types";

/**
 * Adaptadores placeholder para Cursor y Copilot.
 *
 * Realidad técnica (ver DESIGN.md §6): ninguna de las dos expone conteo de
 * tokens local fiable. Quedan declaradas detrás de la misma interfaz para
 * activarlas en la Fase 2, cuando aproximemos su uso (chats/aceptaciones) y
 * calibremos su `coefficient` con datos del piloto.
 */
abstract class UnavailableProvider implements UsageProvider {
  abstract readonly id: ToolId;
  abstract readonly coefficient: number;

  async isAvailable(): Promise<boolean> {
    return false; // se habilitará en Fase 2
  }

  async poll(): Promise<SessionMetric[]> {
    return [];
  }
}

export class CursorProvider extends UnavailableProvider {
  readonly id = "cursor" as const;
  readonly coefficient = 0.8;
}

export class CopilotProvider extends UnavailableProvider {
  readonly id = "copilot" as const;
  readonly coefficient = 0.5;
}
