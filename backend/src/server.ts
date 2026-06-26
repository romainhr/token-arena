import Fastify from "fastify";
import * as fs from "fs";
import * as path from "path";
import { closeWeek } from "./cycle";
import { createRepo, HttpError, Repo } from "./repo";
import { SyncRequest } from "./types";
import { currentWeekId } from "./week";

const PORT = Number(process.env.PORT ?? 8787);
const DB_PATH = process.env.TOKENARENA_DB; // opcional

export function buildServer(repo: Repo) {
  const app = Fastify({ logger: { level: process.env.LOG_LEVEL ?? "info" } });

  app.setErrorHandler((err, _req, reply) => {
    if (err instanceof HttpError) {
      reply.status(err.status).send({ error: err.message });
      return;
    }
    app.log.error(err);
    reply.status(500).send({ error: "Error interno" });
  });

  app.get("/health", async () => ({ ok: true, week: currentWeekId() }));

  // Dashboard de managers: panorama de la semana en una sola llamada.
  app.get<{ Querystring: { week?: string } }>("/v1/dashboard", async (req) =>
    repo.dashboard(req.query.week ?? currentWeekId())
  );

  // Página del dashboard (HTML servido; consume /v1/dashboard en vivo).
  app.get("/", async (_req, reply) => {
    const file = path.join(__dirname, "..", "public", "dashboard.html");
    const partial = fs.readFileSync(file, "utf8");
    const html =
      `<!doctype html><html lang="es"><head><meta charset="utf-8">` +
      `<meta name="viewport" content="width=device-width, initial-scale=1">` +
      `<title>TokenArena · Liga</title></head><body>${partial}</body></html>`;
    reply.type("text/html").send(html);
  });

  // Crear equipo -> devuelve el código de invitación.
  app.post("/v1/teams", async (req) => {
    const body = req.body as { name?: string; deviceId?: string; mode?: "internal" | "public" };
    if (!body?.name || !body?.deviceId) {
      throw new HttpError(400, "Se requieren 'name' y 'deviceId'");
    }
    const team = await repo.createTeam(body.name, body.deviceId, body.mode ?? "internal");
    return { teamId: team.id, name: team.name, inviteCode: team.inviteCode, mode: team.mode };
  });

  // Unirse a un equipo con código.
  app.post("/v1/teams/join", async (req) => {
    const body = req.body as { inviteCode?: string; deviceId?: string; displayName?: string };
    if (!body?.inviteCode || !body?.deviceId) {
      throw new HttpError(400, "Se requieren 'inviteCode' y 'deviceId'");
    }
    const { team, user } = await repo.joinTeam(body.inviteCode, body.deviceId, body.displayName);
    return { teamId: team.id, name: team.name, members: await repo.memberCount(team.id), userId: user.id };
  });

  // Sync de métricas (solo agregados). La extensión llama aquí periódicamente.
  app.post("/v1/sync", async (req) => {
    const body = req.body as SyncRequest;
    if (!body?.teamCode || !body?.deviceId || !Array.isArray(body?.scores)) {
      throw new HttpError(400, "Payload de sync inválido");
    }
    const { team, user, upserted } = await repo.syncScores(
      body.teamCode,
      body.deviceId,
      body.scores,
      body.displayName
    );
    return { ok: true, teamId: team.id, userId: user.id, upserted };
  });

  // Leaderboard del equipo (semana actual por defecto, o ?week=YYYY-Www).
  app.get<{ Params: { code: string }; Querystring: { week?: string } }>(
    "/v1/teams/:code/leaderboard",
    async (req) => repo.teamLeaderboard(req.params.code, req.query.week ?? currentWeekId())
  );

  // Aportar al pote (empresa o ad simulado).
  app.post<{ Params: { code: string } }>("/v1/teams/:code/pot", async (req) => {
    const team = await repo.teamByInvite(req.params.code);
    if (!team) {
      throw new HttpError(404, "Código de equipo no encontrado");
    }
    const body = req.body as { amount?: number; source?: "company" | "ad-sim" | "ad-real"; week?: string };
    if (typeof body?.amount !== "number") {
      throw new HttpError(400, "Se requiere 'amount' numérico");
    }
    const week = body.week ?? currentWeekId();
    await repo.addToPot(team.id, body.amount, body.source ?? "company", week);
    return { ok: true, potCents: await repo.potForWeek(team.id, week) };
  });

  // Liga global.
  app.get<{ Querystring: { week?: string } }>("/v1/league", async (req) =>
    repo.league(req.query.week ?? currentWeekId())
  );

  // Cierre semanal (winner-takes-all). En producción lo dispara un cron.
  app.post<{ Body: { week?: string } }>("/v1/cycle/close", async (req) => {
    const week = req.body?.week ?? currentWeekId();
    return { week, results: await closeWeek(repo, week) };
  });

  return app;
}

async function main() {
  const repo = await createRepo(DB_PATH);
  const app = buildServer(repo);
  await app.listen({ port: PORT, host: "0.0.0.0" });
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
