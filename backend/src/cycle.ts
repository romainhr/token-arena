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
 * Idempotente: si la semana ya está cerrada para un equipo, no la recalcula.
 */
export async function closeWeek(repo: Repo, weekId: string): Promise<WeeklyClose[]> {
  const teams = await repo.listTeams();
  const results: WeeklyClose[] = [];

  for (const team of teams) {
    if (await repo.weeklyResultExists(team.id, weekId)) {
      continue; // ya cerrada — idempotente
    }
    const board = await repo.leaderboardForTeam(team, weekId);
    const pot = board.potCents;

    if (!board.eligible) {
      results.push({
        teamId: team.id,
        teamName: team.name,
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
    await repo.recordWeeklyResult(team.id, weekId, winner?.userId ?? null, winner ? pot : 0);
    results.push({
      teamId: team.id,
      teamName: team.name,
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
