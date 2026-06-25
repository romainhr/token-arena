import { LeagueEntry, TeamLeaderboard } from "../api/ApiClient";

/** Datos que alimentan el panel. Sin dependencia de vscode → testeable en Node. */
export interface PanelData {
  serverConfigured: boolean;
  teamCode: string;
  myUserId: string | null;
  todayScore: number;
  leaderboard: TeamLeaderboard | null;
  league: LeagueEntry[];
}

/** Render puro: PanelData -> HTML. */
export function renderHtml(data: PanelData, nonce: string, cspSource = ""): string {
  const csp =
    `default-src 'none'; style-src ${cspSource} 'nonce-${nonce}'; script-src 'nonce-${nonce}';`;
  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<style nonce="${nonce}">${styles()}</style>
</head>
<body>
${bodyHtml(data)}
<script nonce="${nonce}">
  const vscode = acquireVsCodeApi();
  const btn = document.getElementById('refresh');
  if (btn) btn.addEventListener('click', () => {
    btn.textContent = 'Actualizando…';
    vscode.postMessage({ type: 'refresh' });
  });
</script>
</body>
</html>`;
}

export function bodyHtml(data: PanelData): string {
  if (!data.serverConfigured) {
    return notice(
      "Sin servidor configurado",
      "Define <code>tokenArena.serverUrl</code> y <code>tokenArena.teamCode</code> en los ajustes para ver el ranking de tu equipo."
    );
  }
  if (!data.teamCode) {
    return notice(
      "Aún no estás en un equipo",
      "Ejecuta <strong>TokenArena: Unirse a un equipo con código</strong> para empezar a competir."
    );
  }
  const lb = data.leaderboard;
  if (!lb) {
    return notice(
      "No se pudo contactar el backend",
      "Comprueba que el servidor esté en marcha y vuelve a actualizar."
    );
  }

  const me = lb.entries.find((e) => e.userId === data.myUserId);
  const myRank = me ? lb.entries.indexOf(me) + 1 : null;
  const potUnits = (lb.potCents / 100).toFixed(2);

  return `
<header>
  <div>
    <h1>$ TokenArena</h1>
    <div class="sub">Equipo <strong>${esc(lb.teamName)}</strong> · semana ${esc(lb.weekId)}</div>
  </div>
  <button id="refresh">Actualizar</button>
</header>

<div class="cards">
  <div class="card pot">
    <div class="label">Pote del equipo</div>
    <div class="big">${potUnits}</div>
    <div class="muted">winner-takes-all · ${
      lb.eligible ? "equipo elegible" : '<span class="warn">faltan miembros (mín. 2)</span>'
    }</div>
  </div>
  <div class="card">
    <div class="label">Tu posición</div>
    <div class="big">${myRank ? "#" + myRank : "—"}</div>
    <div class="muted">Score hoy: ${fmt(data.todayScore)}</div>
  </div>
  <div class="card">
    <div class="label">Miembros</div>
    <div class="big">${lb.members}</div>
    <div class="muted">${lb.entries.length} con actividad esta semana</div>
  </div>
</div>

<h2>Ranking del equipo</h2>
<table>
  <thead><tr><th>#</th><th>Compañero</th><th class="num">Score semana</th><th class="num">Días</th></tr></thead>
  <tbody>
    ${
      lb.entries.length
        ? lb.entries
            .map((e, i) => {
              const isMe = e.userId === data.myUserId;
              const crown = i === 0 ? " 👑" : "";
              return `<tr class="${isMe ? "me" : ""}">
        <td>${i + 1}</td>
        <td>${esc(e.displayName)}${crown}${isMe ? ' <span class="tag">tú</span>' : ""}</td>
        <td class="num">${fmt(e.weekScore)}</td>
        <td class="num">${e.activeDays}</td>
      </tr>`;
            })
            .join("")
        : `<tr><td colspan="4" class="muted">Todavía no hay actividad esta semana.</td></tr>`
    }
  </tbody>
</table>

<h2>Liga global</h2>
<table>
  <thead><tr><th>#</th><th>Equipo</th><th class="num">Score semana</th><th class="num">Miembros</th></tr></thead>
  <tbody>
    ${
      data.league.length
        ? data.league
            .map((t, i) => {
              const mine = t.teamId === lb.teamId;
              return `<tr class="${mine ? "me" : ""}">
        <td>${i + 1}</td>
        <td>${esc(t.teamName)}${mine ? ' <span class="tag">tu equipo</span>' : ""}</td>
        <td class="num">${fmt(t.weekScore)}</td>
        <td class="num">${t.members}</td>
      </tr>`;
            })
            .join("")
        : `<tr><td colspan="4" class="muted">Sin equipos todavía.</td></tr>`
    }
  </tbody>
</table>
`;
}

function notice(title: string, html: string): string {
  return `
<header><h1>$ TokenArena</h1><button id="refresh">Actualizar</button></header>
<div class="card notice"><div class="label">${esc(title)}</div><p>${html}</p></div>`;
}

export function styles(): string {
  return `
  * { box-sizing: border-box; }
  body { font-family: var(--vscode-font-family); color: var(--vscode-foreground);
         padding: 16px 20px; font-size: 13px; }
  header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; }
  h1 { font-size: 18px; margin: 0; }
  h2 { font-size: 14px; margin: 22px 0 8px; opacity: .9; }
  .sub { opacity: .7; margin-top: 2px; }
  button { background: var(--vscode-button-background); color: var(--vscode-button-foreground);
           border: none; padding: 6px 12px; border-radius: 4px; cursor: pointer; font-size: 12px; }
  button:hover { background: var(--vscode-button-hoverBackground); }
  .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 12px; }
  .card { background: var(--vscode-editorWidget-background, rgba(127,127,127,.08));
          border: 1px solid var(--vscode-widget-border, rgba(127,127,127,.2));
          border-radius: 8px; padding: 14px 16px; }
  .card.pot { border-color: var(--vscode-charts-yellow, #d7ba7d); }
  .card .label { text-transform: uppercase; font-size: 10px; letter-spacing: .06em; opacity: .65; }
  .card .big { font-size: 26px; font-weight: 700; margin: 4px 0; }
  .muted { opacity: .6; font-size: 12px; }
  .warn { color: var(--vscode-charts-orange, #e09b3a); }
  .notice p { opacity: .8; line-height: 1.5; }
  table { width: 100%; border-collapse: collapse; }
  th, td { text-align: left; padding: 7px 10px; border-bottom: 1px solid var(--vscode-widget-border, rgba(127,127,127,.15)); }
  th { font-size: 10px; text-transform: uppercase; letter-spacing: .05em; opacity: .6; }
  td.num, th.num { text-align: right; font-variant-numeric: tabular-nums; }
  tr.me { background: var(--vscode-list-activeSelectionBackground, rgba(90,150,255,.15)); }
  .tag { font-size: 10px; background: var(--vscode-badge-background); color: var(--vscode-badge-foreground);
         padding: 1px 6px; border-radius: 8px; margin-left: 4px; }
  code { background: rgba(127,127,127,.18); padding: 1px 5px; border-radius: 3px; }
  `;
}

function fmt(n: number): string {
  return Math.round(n).toLocaleString("es-ES");
}

export function esc(s: string): string {
  return String(s).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!)
  );
}
