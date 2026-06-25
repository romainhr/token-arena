import * as vscode from "vscode";
import { PanelData, renderHtml } from "./panelHtml";

export { PanelData } from "./panelHtml";

/** Panel webview de TokenArena: leaderboard, pote y liga dentro de VSCode. */
export class TeamPanel {
  static current: TeamPanel | undefined;
  private static readonly viewType = "tokenArena.panel";

  private readonly panel: vscode.WebviewPanel;
  private disposed = false;

  /** Callback que la extensión inyecta para recargar datos. */
  onRefresh?: () => void | Promise<void>;

  private constructor(panel: vscode.WebviewPanel) {
    this.panel = panel;
    this.panel.onDidDispose(() => this.dispose());
    this.panel.webview.onDidReceiveMessage((msg) => {
      if (msg?.type === "refresh") {
        void this.onRefresh?.();
      }
    });
  }

  static createOrShow(): TeamPanel {
    const column = vscode.window.activeTextEditor?.viewColumn ?? vscode.ViewColumn.One;
    if (TeamPanel.current) {
      TeamPanel.current.panel.reveal(column);
      return TeamPanel.current;
    }
    const panel = vscode.window.createWebviewPanel(TeamPanel.viewType, "TokenArena", column, {
      enableScripts: true,
      retainContextWhenHidden: true,
    });
    TeamPanel.current = new TeamPanel(panel);
    return TeamPanel.current;
  }

  update(data: PanelData): void {
    if (this.disposed) {
      return;
    }
    const nonce = makeNonce();
    this.panel.webview.html = renderHtml(data, nonce, this.panel.webview.cspSource);
  }

  dispose(): void {
    this.disposed = true;
    TeamPanel.current = undefined;
    this.panel.dispose();
  }
}

function makeNonce(): string {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  let out = "";
  for (let i = 0; i < 24; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}
