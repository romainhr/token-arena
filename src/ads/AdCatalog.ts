/**
 * Catálogo de anuncios SIMULADO para el MVP (DESIGN.md §4).
 *
 * No hay anunciantes reales todavía: estos placeholders sirven para validar la
 * mecánica completa (impresión -> valor -> pote del equipo -> reparto) sin
 * depender de demanda externa. En la Fase 3 se reemplaza por un marketplace de
 * pujas real.
 */
export interface Ad {
  id: string;
  /** Texto corto que cabe en la status bar. */
  text: string;
  /** Valor ficticio que aporta cada impresión al pote (céntimos simulados). */
  impressionValue: number;
  /** Valor ficticio de un clic (típicamente ~50x impresión, como Kickbacks). */
  clickValue: number;
}

export const AD_CATALOG: Ad[] = [
  {
    id: "tip-prompt",
    text: "💡 Tip IA: divide tareas grandes en pasos para mejores resultados",
    impressionValue: 1,
    clickValue: 50,
  },
  {
    id: "company-adopt",
    text: "🚀 Gosocket IA Week — comparte tu mejor flujo con IA",
    impressionValue: 1,
    clickValue: 50,
  },
  {
    id: "sponsor-demo",
    text: "📣 [Espacio patrocinado] Tu marca aquí — TokenArena",
    impressionValue: 2,
    clickValue: 80,
  },
  {
    id: "tip-review",
    text: "🔍 Tip IA: pide a la IA que revise su propio diff antes de commitear",
    impressionValue: 1,
    clickValue: 50,
  },
];

/** Rotación determinista sencilla basada en un índice incremental. */
export class AdRotator {
  private index = 0;

  constructor(private readonly catalog: Ad[] = AD_CATALOG) {}

  current(): Ad {
    return this.catalog[this.index % this.catalog.length];
  }

  next(): Ad {
    this.index = (this.index + 1) % this.catalog.length;
    return this.current();
  }
}
