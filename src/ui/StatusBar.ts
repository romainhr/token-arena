import * as vscode from "vscode";
import { Ad, AdRotator } from "../ads/AdCatalog";

/**
 * Renderiza dos elementos en la status bar:
 *  - El anuncio rotatorio (placeholder en MVP) -> al hacer clic cuenta como "click".
 *  - El Score del día y el estado del equipo -> al hacer clic abre las stats.
 */
export class StatusBar implements vscode.Disposable {
  private readonly adItem: vscode.StatusBarItem;
  private readonly scoreItem: vscode.StatusBarItem;
  private readonly rotator = new AdRotator();
  private rotationTimer?: NodeJS.Timeout;

  /** Callback para registrar impresiones/clicks de ads en el PotLedger local. */
  onAdImpression?: (ad: Ad) => void;
  onAdClick?: (ad: Ad) => void;

  constructor() {
    this.adItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
    this.adItem.command = "tokenArena.adClick";
    this.adItem.tooltip = "Anuncio patrocinado (TokenArena). Clic para abrir.";

    this.scoreItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
    this.scoreItem.command = "tokenArena.openPanel";
    this.scoreItem.tooltip = "Abrir el panel del equipo (ranking, pote, liga).";
  }

  start(adRotationSeconds: number): void {
    this.renderAd(this.rotator.current());
    this.adItem.show();
    this.scoreItem.show();

    this.rotationTimer = setInterval(
      () => this.renderAd(this.rotator.next()),
      Math.max(5, adRotationSeconds) * 1000
    );
  }

  private renderAd(ad: Ad): void {
    this.adItem.text = `$(megaphone) ${ad.text}`;
    this.onAdImpression?.(ad);
  }

  /** Devuelve el ad actualmente mostrado (para registrar un clic). */
  currentAd(): Ad {
    return this.rotator.current();
  }

  setScore(score: number, teamLabel: string): void {
    this.scoreItem.text = `$(flame) ${score.toLocaleString()} · ${teamLabel}`;
  }

  setNoTeam(): void {
    this.scoreItem.text = `$(organization) TokenArena: únete a un equipo`;
    this.scoreItem.command = "tokenArena.joinTeam";
  }

  dispose(): void {
    if (this.rotationTimer) {
      clearInterval(this.rotationTimer);
    }
    this.adItem.dispose();
    this.scoreItem.dispose();
  }
}
