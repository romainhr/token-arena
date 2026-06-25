import assert from "node:assert";
import { buildServer } from "./server";
import { openDb } from "./db";
import { Repo } from "./repo";
import { closeWeek } from "./cycle";
import { currentWeekId } from "./week";

/**
 * Prueba end-to-end del flujo de la Fase 1 contra una base en memoria.
 * Ejecuta: npm run build && npm run seed
 */
async function main() {
  const repo = new Repo(openDb(":memory:"));
  const app = buildServer(repo);
  const week = currentWeekId();
  const today = new Date().toISOString().slice(0, 10);

  const post = async (url: string, payload: object) => {
    const res = await app.inject({ method: "POST", url, payload });
    return res.json() as any;
  };
  const get = async (url: string) => {
    const res = await app.inject({ method: "GET", url });
    return res.json() as any;
  };

  // 1) Ana crea un equipo
  const team = await post("/v1/teams", { name: "Los Tokenizados", deviceId: "device-ana" });
  console.log("Equipo creado:", team.name, "código:", team.inviteCode);
  assert.ok(team.inviteCode, "debe devolver código de invitación");
  const code = team.inviteCode;

  // 2) Beto se une con el código
  const join = await post("/v1/teams/join", {
    inviteCode: code,
    deviceId: "device-beto",
    displayName: "Beto",
  });
  assert.strictEqual(join.members, 2, "el equipo debe tener 2 miembros");
  console.log("Beto unido. Miembros:", join.members);

  // 3) Ambos sincronizan su Score de hoy (Ana gasta más calidad que Beto)
  await post("/v1/sync", {
    teamCode: code,
    deviceId: "device-ana",
    displayName: "Ana",
    scores: [{ date: today, score: 1500, tokensNorm: 1500, sessions: 5 }],
  });
  await post("/v1/sync", {
    teamCode: code,
    deviceId: "device-beto",
    displayName: "Beto",
    scores: [{ date: today, score: 900, tokensNorm: 900, sessions: 3 }],
  });

  // 4) La empresa aporta al pote
  const pot = await post(`/v1/teams/${code}/pot`, { amount: 5000, source: "company" });
  assert.strictEqual(pot.potCents, 5000, "el pote debe ser 5000");
  console.log("Pote del equipo:", pot.potCents);

  // 5) Leaderboard del equipo
  const board = await get(`/v1/teams/${code}/leaderboard`);
  console.log("\nLeaderboard del equipo (semana", board.weekId + "):");
  board.entries.forEach((e: any, i: number) =>
    console.log(`  ${i + 1}. ${e.displayName}: ${e.weekScore} (días activos: ${e.activeDays})`)
  );
  assert.strictEqual(board.eligible, true, "equipo elegible con 2 miembros");
  assert.strictEqual(board.entries[0].displayName, "Ana", "Ana va primera");
  assert.strictEqual(board.projectedWinnerUserId, board.entries[0].userId);

  // 6) Liga global
  const league = await get("/v1/league");
  console.log("\nLiga global:");
  league.forEach((t: any, i: number) =>
    console.log(`  ${i + 1}. ${t.teamName}: ${t.weekScore} (${t.members} miembros)`)
  );
  assert.ok(league.length >= 1);

  // 7) Cierre semanal: winner-takes-all
  const close = closeWeek(repo, week);
  const ours = close.find((r) => r.teamName === "Los Tokenizados")!;
  console.log("\nCierre semanal:");
  console.log(`  Ganador: ${ours.winnerName} se lleva ${ours.potAwarded}`);
  assert.strictEqual(ours.winnerName, "Ana", "Ana gana el pote");
  assert.strictEqual(ours.potAwarded, 5000, "se lleva todo el pote");

  // 8) Idempotencia: cerrar otra vez no duplica
  const closeAgain = closeWeek(repo, week);
  assert.strictEqual(
    closeAgain.find((r) => r.teamName === "Los Tokenizados"),
    undefined,
    "no debe recerrar una semana ya cerrada"
  );

  console.log("\n✅ Todas las aserciones pasaron.");
  await app.close();
}

main().catch((err) => {
  console.error("❌ Prueba falló:", err);
  process.exit(1);
});
