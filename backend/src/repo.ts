import * as crypto from "crypto";
import { SqlDriver } from "./data/SqlDriver";
import { openStore } from "./db";
import {
  DashboardData,
  LeaderboardEntry,
  LeagueEntry,
  PotSource,
  SyncDailyScore,
  Team,
  TeamLeaderboard,
  TeamMode,
  User,
} from "./types";
import { currentWeekId, weekRange } from "./week";

/**
 * Acceso a datos y lógica de persistencia. Toda I/O pasa por `SqlDriver` (async),
 * de modo que cambiar de SQLite a Postgres/D1 no toca esta clase.
 */
export class Repo {
  constructor(private readonly driver: SqlDriver, private readonly now: () => number = Date.now) {}

  // --- usuarios ---

  async upsertUser(deviceId: string, displayName?: string, email?: string): Promise<User> {
    const existing = await this.driver.get<any>("SELECT * FROM users WHERE device_id = ?", [deviceId]);
    if (existing) {
      if (displayName && displayName !== existing.display_name) {
        await this.driver.run("UPDATE users SET display_name = ? WHERE id = ?", [displayName, existing.id]);
        existing.display_name = displayName;
      }
      return rowToUser(existing);
    }
    const id = crypto.randomUUID();
    const ts = this.now();
    const name = displayName ?? shortName(deviceId);
    await this.driver.run(
      "INSERT INTO users (id, device_id, email, display_name, created_at) VALUES (?, ?, ?, ?, ?)",
      [id, deviceId, email ?? null, name, ts]
    );
    return { id, deviceId, email: email ?? null, displayName: name, createdAt: ts };
  }

  // --- equipos ---

  async createTeam(name: string, createdByDeviceId: string, mode: TeamMode = "internal"): Promise<Team> {
    const creator = await this.upsertUser(createdByDeviceId);
    const id = crypto.randomUUID();
    const inviteCode = genInviteCode();
    const ts = this.now();
    await this.driver.run(
      "INSERT INTO teams (id, name, invite_code, created_by, mode, created_at) VALUES (?, ?, ?, ?, ?, ?)",
      [id, name, inviteCode, creator.id, mode, ts]
    );
    await this.addMember(id, creator.id, ts);
    return { id, name, inviteCode, createdBy: creator.id, mode, createdAt: ts };
  }

  async teamByInvite(inviteCode: string): Promise<Team | null> {
    const row = await this.driver.get<any>("SELECT * FROM teams WHERE invite_code = ?", [inviteCode]);
    return row ? rowToTeam(row) : null;
  }

  async listTeams(): Promise<Team[]> {
    const rows = await this.driver.all<any>("SELECT * FROM teams");
    return rows.map(rowToTeam);
  }

  async joinTeam(
    inviteCode: string,
    deviceId: string,
    displayName?: string
  ): Promise<{ team: Team; user: User }> {
    const team = await this.teamByInvite(inviteCode);
    if (!team) {
      throw new HttpError(404, "Código de equipo no encontrado");
    }
    const user = await this.upsertUser(deviceId, displayName);
    await this.addMember(team.id, user.id, this.now());
    return { team, user };
  }

  private async addMember(teamId: string, userId: string, ts: number): Promise<void> {
    await this.driver.run(
      `INSERT INTO team_members (team_id, user_id, joined_at, active) VALUES (?, ?, ?, 1)
       ON CONFLICT(team_id, user_id) DO UPDATE SET active = 1`,
      [teamId, userId, ts]
    );
  }

  async memberCount(teamId: string): Promise<number> {
    const row = await this.driver.get<any>(
      "SELECT COUNT(*) c FROM team_members WHERE team_id = ? AND active = 1",
      [teamId]
    );
    return Number(row?.c ?? 0);
  }

  // --- sync de scores ---

  async syncScores(
    inviteCode: string,
    deviceId: string,
    scores: SyncDailyScore[],
    displayName?: string
  ): Promise<{ team: Team; user: User; upserted: number }> {
    const team = await this.teamByInvite(inviteCode);
    if (!team) {
      throw new HttpError(404, "Código de equipo no encontrado");
    }
    const user = await this.upsertUser(deviceId, displayName);
    await this.addMember(team.id, user.id, this.now());

    const ts = this.now();
    let upserted = 0;
    for (const s of scores) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(s.date)) {
        continue;
      }
      await this.driver.run(
        `INSERT INTO daily_scores (user_id, team_id, date, score, tokens_norm, sessions, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(user_id, team_id, date) DO UPDATE SET
           score = excluded.score,
           tokens_norm = excluded.tokens_norm,
           sessions = excluded.sessions,
           updated_at = excluded.updated_at`,
        [
          user.id,
          team.id,
          s.date,
          Math.max(0, Math.round(s.score)),
          Math.max(0, Math.round(s.tokensNorm)),
          Math.max(0, Math.round(s.sessions)),
          ts,
        ]
      );
      upserted++;
    }
    return { team, user, upserted };
  }

  // --- pote ---

  async addToPot(teamId: string, amount: number, source: PotSource, weekId = currentWeekId()): Promise<void> {
    await this.driver.run(
      "INSERT INTO pot_ledger (id, team_id, week_id, source, amount, created_at) VALUES (?, ?, ?, ?, ?, ?)",
      [crypto.randomUUID(), teamId, weekId, source, Math.round(amount), this.now()]
    );
  }

  async potForWeek(teamId: string, weekId: string): Promise<number> {
    const row = await this.driver.get<any>(
      "SELECT COALESCE(SUM(amount),0) total FROM pot_ledger WHERE team_id = ? AND week_id = ?",
      [teamId, weekId]
    );
    return Number(row?.total ?? 0);
  }

  // --- leaderboards ---

  async teamLeaderboard(inviteCode: string, weekId = currentWeekId()): Promise<TeamLeaderboard> {
    const team = await this.teamByInvite(inviteCode);
    if (!team) {
      throw new HttpError(404, "Código de equipo no encontrado");
    }
    return this.buildLeaderboard(team, weekId);
  }

  private async buildLeaderboard(team: Team, weekId: string): Promise<TeamLeaderboard> {
    const { startDate, endDate } = weekRange(weekId);
    const rows = await this.driver.all<any>(
      `SELECT u.id "userId", u.display_name "displayName",
              SUM(d.score) "weekScore",
              SUM(d.tokens_norm) "tokensNorm",
              COUNT(DISTINCT d.date) "activeDays"
       FROM daily_scores d
       JOIN users u ON u.id = d.user_id
       WHERE d.team_id = ? AND d.date BETWEEN ? AND ?
       GROUP BY u.id, u.display_name
       ORDER BY "weekScore" DESC`,
      [team.id, startDate, endDate]
    );

    const entries: LeaderboardEntry[] = rows.map((r) => ({
      userId: r.userId,
      displayName: r.displayName,
      weekScore: Number(r.weekScore ?? 0),
      tokensNorm: Number(r.tokensNorm ?? 0),
      activeDays: Number(r.activeDays ?? 0),
    }));

    const members = await this.memberCount(team.id);
    const potCents = await this.potForWeek(team.id, weekId);
    return {
      teamId: team.id,
      teamName: team.name,
      weekId,
      eligible: members >= 2,
      members,
      potCents,
      entries,
      projectedWinnerUserId: entries.length ? entries[0].userId : null,
    };
  }

  async league(weekId = currentWeekId()): Promise<LeagueEntry[]> {
    const { startDate, endDate } = weekRange(weekId);
    const rows = await this.driver.all<any>(
      `SELECT t.id "teamId", t.name "teamName",
              COALESCE(SUM(d.score),0) "weekScore",
              (SELECT COUNT(*) FROM team_members m WHERE m.team_id = t.id AND m.active = 1) members
       FROM teams t
       LEFT JOIN daily_scores d ON d.team_id = t.id AND d.date BETWEEN ? AND ?
       GROUP BY t.id, t.name
       ORDER BY "weekScore" DESC`,
      [startDate, endDate]
    );
    return rows.map((r) => ({
      teamId: r.teamId,
      teamName: r.teamName,
      weekScore: Number(r.weekScore ?? 0),
      members: Number(r.members ?? 0),
    }));
  }

  async dashboard(weekId = currentWeekId()): Promise<DashboardData> {
    const teamList = await this.listTeams();
    const built = await Promise.all(
      teamList.map(async (t) => {
        const board = await this.buildLeaderboard(t, weekId);
        const winner = board.entries[0] ?? null;
        return {
          teamId: board.teamId,
          teamName: board.teamName,
          members: board.members,
          eligible: board.eligible,
          potCents: board.potCents,
          weekScore: board.entries.reduce((acc, e) => acc + e.weekScore, 0),
          projectedWinner: winner
            ? { displayName: winner.displayName, weekScore: winner.weekScore }
            : null,
          entries: board.entries,
        };
      })
    );
    built.sort((a, b) => b.weekScore - a.weekScore);

    const participantsRow = await this.driver.get<any>(
      "SELECT COUNT(DISTINCT user_id) c FROM team_members WHERE active = 1"
    );

    return {
      weekId,
      totals: {
        teams: built.length,
        participants: Number(participantsRow?.c ?? 0),
        potCents: built.reduce((acc, t) => acc + t.potCents, 0),
      },
      teams: built,
    };
  }

  // --- cierre semanal (usado por cycle.ts) ---

  async weeklyResultExists(teamId: string, weekId: string): Promise<boolean> {
    const row = await this.driver.get<any>(
      "SELECT 1 ok FROM weekly_results WHERE team_id = ? AND week_id = ?",
      [teamId, weekId]
    );
    return !!row;
  }

  async recordWeeklyResult(
    teamId: string,
    weekId: string,
    winnerUserId: string | null,
    potAwarded: number
  ): Promise<void> {
    await this.driver.run(
      `INSERT INTO weekly_results (team_id, week_id, winner_user_id, pot_awarded, closed_at)
       VALUES (?, ?, ?, ?, ?)`,
      [teamId, weekId, winnerUserId, potAwarded, this.now()]
    );
  }

  /** Reusa el leaderboard ya calculado (para cycle.ts sin re-resolver el equipo). */
  leaderboardForTeam(team: Team, weekId: string): Promise<TeamLeaderboard> {
    return this.buildLeaderboard(team, weekId);
  }

  close(): Promise<void> {
    return this.driver.close();
  }
}

/** Crea un Repo respaldado por el almacén del entorno (Postgres si DATABASE_URL, si no SQLite). */
export async function createRepo(dbPath?: string, now?: () => number): Promise<Repo> {
  return new Repo(await openStore(dbPath), now);
}

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

// --- helpers ---

function rowToUser(r: any): User {
  return {
    id: r.id,
    deviceId: r.device_id,
    email: r.email ?? null,
    displayName: r.display_name,
    createdAt: Number(r.created_at),
  };
}

function rowToTeam(r: any): Team {
  return {
    id: r.id,
    name: r.name,
    inviteCode: r.invite_code,
    createdBy: r.created_by,
    mode: r.mode,
    createdAt: Number(r.created_at),
  };
}

function shortName(deviceId: string): string {
  return `dev-${deviceId.slice(0, 6)}`;
}

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function genInviteCode(): string {
  const pick = () =>
    Array.from({ length: 4 }, () => CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)]).join("");
  return `${pick()}-${pick()}`;
}
