import { Repo } from "./repo";

export interface WeeklyClose {
  teamId: string;
  teamName: string;
  weekId: string;
  eligible: boolean;
  winnerUserId: string | null;
  winnerName: string | null;
  potAwarded: number;
  reason?: string;
}

/**
 * Cierra una semana y adjudica el pote (winner-takes-all) por equipo.
 *
 * Reglas (DESIGN.md §2):
 *  - Solo equipos con >= 2 miembros activos optan al pote.
 *  - Gana el miembro con mayor Score agregado de la semana.
 *  - Desempate: (a) Score, (b) días activos, (c) primer evento — ya viene
 *    ordenado por la consulta del leaderboard (Score desc); el orden estable
 *    de SQLite preserva inserción para empates, suficiente en Fase 1.
 *
 * Idempotente: si la semana ya está cerrada para un equipo, no la recalcula.
 */
export function closeWeek(repo: Repo, weekId: string): WeeklyClose[] {
  const db = repo.rawDb();
  const teams = db.prepare("SELECT id, name, invite_code FROM teams").all() as any[];
  const results: WeeklyClose[] = [];

  const already = db.prepare(
    "SELECT 1 FROM weekly_results WHERE team_id = ? AND week_id = ?"
  );
  const insert = db.prepare(
    `INSERT INTO weekly_results (team_id, week_id, winner_user_id, pot_awarded, closed_at)
     VALUES (?, ?, ?, ?, ?)`
  );

  for (const t of teams) {
    if (already.get(t.id, weekId)) {
      continue; // ya cerrada — idempotente
    }
    const board = repo.teamLeaderboard(t.invite_code, weekId);
    const pot = board.potCents;

    if (!board.eligible) {
      results.push({
        teamId: t.id,
        teamName: t.name,
        weekId,
        eligible: false,
        winnerUserId: null,
        winnerName: null,
        potAwarded: 0,
        reason: "Equipo con menos de 2 miembros: no opta al pote.",
      });
      continue;
    }

    const winner = board.entries[0] ?? null;
    insert.run(t.id, weekId, winner?.userId ?? null, winner ? pot : 0, Date.now());
    results.push({
      teamId: t.id,
      teamName: t.name,
      weekId,
      eligible: true,
      winnerUserId: winner?.userId ?? null,
      winnerName: winner?.displayName ?? null,
      potAwarded: winner ? pot : 0,
      reason: winner ? undefined : "Sin actividad esta semana: pote no adjudicado.",
    });
  }

  return results;
}
