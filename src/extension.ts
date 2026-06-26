import * as crypto from "crypto";
import * as os from "os";
import * as vscode from "vscode";
import { Ad } from "./ads/AdCatalog";
import { ApiClient } from "./api/ApiClient";
import { MetricsCollector } from "./MetricsCollector";
import { DailyScore, ScoreEngine } from "./score/ScoreEngine";
import { SyncClient } from "./SyncClient";
import { StatusBar } from "./ui/StatusBar";
import { TeamPanel } from "./ui/TeamPanel";

let statusBar: StatusBar;
let pollTimer: NodeJS.Timeout | undefined;

/** Pote local simulado: acumula valor de impresiones/clicks de ads (MVP). */
let localPotCents = 0;
let latestScores: DailyScore[] = [];
/** userId que asigna el backend tras el primer sync (para resaltarte en el ranking). */
let myUserId: string | null = null;

export async function activate(context: vscode.ExtensionContext): Promise<void> {
  const collector = new MetricsCollector();
  statusBar = new StatusBar();

  const deviceId = getDeviceId(context);

  // Registrar impresiones y clicks de ads en el pote local simulado.
  statusBar.onAdImpression = (ad: Ad) => {
    localPotCents += ad.impressionValue;
  };

  context.subscriptions.push(
    vscode.commands.registerCommand("tokenArena.adClick", async () => {
      const ad = statusBar.currentAd();
      localPotCents += ad.clickValue;
      await vscode.window.showInformationMessage(`Anuncio: ${ad.text}`);
    }),
    vscode.commands.registerCommand("tokenArena.refresh", () => runCycle(collector)),
    vscode.commands.registerCommand("tokenArena.showStats", () => showStats(collector)),
    vscode.commands.registerCommand("tokenArena.joinTeam", () => joinTeam()),
    vscode.commands.registerCommand("tokenArena.openPanel", async () => {
      const panel = TeamPanel.createOrShow();
      panel.onRefresh = async () => {
        await runCycle(collector);
        await refreshPanel();
      };
      await refreshPanel();
    }),
    statusBar
  );

  const cfg = vscode.workspace.getConfiguration("tokenArena");
  statusBar.start(cfg.get<number>("adRotationSeconds", 20));

  // Primer ciclo y arranque del polling periódico.
  await runCycle(collector);
  schedulePolling(collector);

  context.subscriptions.push(
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration("tokenArena")) {
        schedulePolling(collector);
      }
    })
  );

  void deviceId; // usado por SyncClient cuando haya backend
}

export function deactivate(): void {
  if (pollTimer) {
    clearInterval(pollTimer);
  }
}

function schedulePolling(collector: MetricsCollector): void {
  if (pollTimer) {
    clearInterval(pollTimer);
  }
  const seconds = vscode.workspace
    .getConfiguration("tokenArena")
    .get<number>("pollIntervalSeconds", 60);
  pollTimer = setInterval(() => runCycle(collector), Math.max(15, seconds) * 1000);
}

/** Un ciclo: recoger métricas -> calcular Score -> actualizar UI -> sync. */
async function runCycle(collector: MetricsCollector): Promise<void> {
  const cfg = vscode.workspace.getConfiguration("tokenArena");
  const dailyTokenCap = cfg.get<number>("dailyTokenCap", 2_000_000);
  const perToolDailyCap = cfg.get<Record<string, number>>("perToolDailyCap", {});
  const teamCode = cfg.get<string>("teamCode", "");
  const serverUrl = cfg.get<string>("serverUrl", "");

  const sessions = await collector.collect();
  const engine = new ScoreEngine({ dailyTokenCap, perToolDailyCap });
  latestScores = engine.computeDaily(sessions);

  const today = toLocalDate(new Date());
  const todayScore = latestScores.find((s) => s.date === today)?.score ?? 0;

  if (teamCode) {
    statusBar.setScore(todayScore, `equipo ${teamCode}`);
    const displayName = cfg.get<string>("displayName", "") || os.userInfo().username;
    const sync = new SyncClient(serverUrl, getDeviceIdFromGlobal(), displayName);
    const userId = await sync.sync(teamCode, latestScores);
    if (userId) {
      myUserId = userId;
    }
  } else {
    statusBar.setNoTeam();
  }

  // Si el panel está abierto, refréscalo con los datos nuevos.
  if (TeamPanel.current) {
    await refreshPanel();
  }
}

/** Recoge leaderboard + liga del backend y actualiza el panel webview. */
async function refreshPanel(): Promise<void> {
  if (!TeamPanel.current) {
    return;
  }
  const cfg = vscode.workspace.getConfiguration("tokenArena");
  const serverUrl = cfg.get<string>("serverUrl", "");
  const teamCode = cfg.get<string>("teamCode", "");
  const api = new ApiClient(serverUrl);

  const [leaderboard, league] = await Promise.all([
    api.leaderboard(teamCode),
    api.league(),
  ]);

  const today = toLocalDate(new Date());
  const todayScore = latestScores.find((s) => s.date === today)?.score ?? 0;

  TeamPanel.current.update({
    serverConfigured: !!serverUrl,
    teamCode,
    myUserId,
    todayScore,
    leaderboard,
    league,
  });
}

async function showStats(collector: MetricsCollector): Promise<void> {
  await runCycle(collector);
  const tools = await collector.availableTools();
  const today = toLocalDate(new Date());
  const todayScore = latestScores.find((s) => s.date === today);

  const lines = [
    "# TokenArena",
    "",
    `Herramientas con datos: ${tools.length ? tools.join(", ") : "ninguna detectada"}`,
    `Pote local simulado: ${(localPotCents / 100).toFixed(2)} (unidades ficticias)`,
    "",
    "## Score por día",
    ...latestScores
      .slice(0, 7)
      .map(
        (s) =>
          `- ${s.date}${s.date === today ? " (hoy)" : ""}: **${s.score.toLocaleString()}** ` +
          `(${s.sessions} sesiones, ${s.tokensNorm.toLocaleString()} tokens norm.)`
      ),
  ];

  if (todayScore?.breakdown.notes.length) {
    lines.push("", "## Notas de hoy", ...todayScore.breakdown.notes.map((n) => `- ${n}`));
  }

  const doc = await vscode.workspace.openTextDocument({
    content: lines.join("\n"),
    language: "markdown",
  });
  await vscode.window.showTextDocument(doc, { preview: true });
}

async function joinTeam(): Promise<void> {
  const code = await vscode.window.showInputBox({
    prompt: "Introduce el código de tu equipo (mín. 2 miembros para optar al pote)",
    placeHolder: "p.ej. ABCD-1234",
  });
  if (code) {
    await vscode.workspace
      .getConfiguration("tokenArena")
      .update("teamCode", code.trim(), vscode.ConfigurationTarget.Global);
    await vscode.window.showInformationMessage(`Te has unido al equipo ${code.trim()}.`);
  }
}

// --- utilidades ---

let cachedDeviceId = "";

/** Id anónimo y estable por instalación, guardado en globalState. */
function getDeviceId(context: vscode.ExtensionContext): string {
  const key = "tokenArena.deviceId";
  let id = context.globalState.get<string>(key);
  if (!id) {
    id = crypto.randomUUID();
    void context.globalState.update(key, id);
  }
  cachedDeviceId = id;
  return id;
}

function getDeviceIdFromGlobal(): string {
  return cachedDeviceId || "unknown-device";
}

function toLocalDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
