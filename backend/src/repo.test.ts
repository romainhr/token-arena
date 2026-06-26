import assert from "node:assert";
import { test } from "node:test";
import { closeWeek } from "./cycle";
import { createRepo, Repo } from "./repo";
import { currentWeekId } from "./week";

// Reloj fijo para tests deterministas.
const FIXED = Date.parse("2026-06-25T10:00:00Z");
function freshRepo(): Promise<Repo> {
  return createRepo(":memory:", () => FIXED);
}

const TODAY = "2026-06-25"; // dentro de currentWeekId() por defecto
const week = currentWeekId(new Date(TODAY + "T10:00:00Z"));

test("crear equipo da código y deja 1 miembro", async () => {
  const repo = await freshRepo();
  const team = await repo.createTeam("Equipo A", "dev-1");
  assert.match(team.inviteCode, /^[A-Z0-9]{4}-[A-Z0-9]{4}$/);
  assert.strictEqual(await repo.memberCount(team.id), 1);
});

test("unirse incrementa miembros y hace al equipo elegible", async () => {
  const repo = await freshRepo();
  const team = await repo.createTeam("Equipo A", "dev-1");
  assert.strictEqual((await repo.teamLeaderboard(team.inviteCode)).eligible, false);
  await repo.joinTeam(team.inviteCode, "dev-2", "Beto");
  const board = await repo.teamLeaderboard(team.inviteCode);
  assert.strictEqual(board.members, 2);
  assert.strictEqual(board.eligible, true);
});

test("join con código inexistente lanza error", async () => {
  const repo = await freshRepo();
  await assert.rejects(() => repo.joinTeam("XXXX-XXXX", "dev-9"));
});

test("sync y leaderboard ordenan por Score desc", async () => {
  const repo = await freshRepo();
  const team = await repo.createTeam("Equipo A", "dev-1");
  await repo.syncScores(team.inviteCode, "dev-1", [{ date: TODAY, score: 1500, tokensNorm: 1500, sessions: 5 }], "Ana");
  await repo.syncScores(team.inviteCode, "dev-2", [{ date: TODAY, score: 900, tokensNorm: 900, sessions: 3 }], "Beto");
  const board = await repo.teamLeaderboard(team.inviteCode);
  assert.strictEqual(board.entries[0].displayName, "Ana");
  assert.strictEqual(board.entries[1].displayName, "Beto");
  assert.strictEqual(board.projectedWinnerUserId, board.entries[0].userId);
});

test("sync es idempotente sobre el mismo día (upsert, no acumula)", async () => {
  const repo = await freshRepo();
  const team = await repo.createTeam("Equipo A", "dev-1");
  await repo.syncScores(team.inviteCode, "dev-1", [{ date: TODAY, score: 100, tokensNorm: 100, sessions: 1 }], "Ana");
  await repo.syncScores(team.inviteCode, "dev-1", [{ date: TODAY, score: 500, tokensNorm: 500, sessions: 2 }], "Ana");
  const board = await repo.teamLeaderboard(team.inviteCode);
  assert.strictEqual(board.entries[0].weekScore, 500, "debe reemplazar, no sumar");
});

test("cierre semanal: winner-takes-all y elegibilidad", async () => {
  const repo = await freshRepo();
  const team = await repo.createTeam("Equipo A", "dev-1");
  await repo.joinTeam(team.inviteCode, "dev-2", "Beto");
  await repo.syncScores(team.inviteCode, "dev-1", [{ date: TODAY, score: 1500, tokensNorm: 1500, sessions: 5 }], "Ana");
  await repo.syncScores(team.inviteCode, "dev-2", [{ date: TODAY, score: 900, tokensNorm: 900, sessions: 3 }], "Beto");
  await repo.addToPot(team.id, 5000, "company");

  const res = (await closeWeek(repo, week)).find((r) => r.teamId === team.id)!;
  assert.strictEqual(res.eligible, true);
  assert.strictEqual(res.winnerName, "Ana");
  assert.strictEqual(res.potAwarded, 5000);
});

test("cierre semanal es idempotente (no readjudica)", async () => {
  const repo = await freshRepo();
  const team = await repo.createTeam("Equipo A", "dev-1");
  await repo.joinTeam(team.inviteCode, "dev-2", "Beto");
  await repo.syncScores(team.inviteCode, "dev-1", [{ date: TODAY, score: 10, tokensNorm: 10, sessions: 1 }], "Ana");
  await repo.addToPot(team.id, 100, "company");
  await closeWeek(repo, week);
  const second = (await closeWeek(repo, week)).find((r) => r.teamId === team.id);
  assert.strictEqual(second, undefined, "no debe volver a cerrar la misma semana");
});

test("equipo con <2 miembros no opta al pote al cerrar", async () => {
  const repo = await freshRepo();
  const team = await repo.createTeam("Solo", "dev-1");
  await repo.syncScores(team.inviteCode, "dev-1", [{ date: TODAY, score: 999, tokensNorm: 999, sessions: 1 }], "Ana");
  await repo.addToPot(team.id, 5000, "company");
  const res = (await closeWeek(repo, week)).find((r) => r.teamId === team.id)!;
  assert.strictEqual(res.eligible, false);
  assert.strictEqual(res.potAwarded, 0);
});

test("dashboard agrega totales y ordena equipos por Score", async () => {
  const repo = await freshRepo();
  const a = await repo.createTeam("Equipo A", "dev-1");
  await repo.joinTeam(a.inviteCode, "dev-2", "Beto");
  await repo.syncScores(a.inviteCode, "dev-1", [{ date: TODAY, score: 1000, tokensNorm: 1000, sessions: 2 }], "Ana");
  const b = await repo.createTeam("Equipo B", "dev-3");
  await repo.syncScores(b.inviteCode, "dev-3", [{ date: TODAY, score: 5000, tokensNorm: 5000, sessions: 4 }], "Carla");

  const dash = await repo.dashboard();
  assert.strictEqual(dash.totals.teams, 2);
  assert.strictEqual(dash.totals.participants, 3);
  assert.strictEqual(dash.teams[0].teamName, "Equipo B", "B va primero por mayor Score");
});
