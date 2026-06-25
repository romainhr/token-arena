import { DatabaseSync } from "node:sqlite";
import * as crypto from "crypto";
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

/** Acceso a datos. Toda la lógica de persistencia vive aquí. */
export class Repo {
  constructor(private readonly db: DatabaseSync, private readonly now: () => number = Date.now) {}

  // --- usuarios ---

  /** Crea u obtiene el usuario asociado a un deviceId. */
  upsertUser(deviceId: string, displayName?: string, email?: string): User {
    const existing = this.db
      .prepare("SELECT * FROM users WHERE device_id = ?")
      .get(deviceId) as any;
    if (existing) {
      if (displayName && displayName !== existing.display_name) {
        this.db
          .prepare("UPDATE users SET display_name = ? WHERE id = ?")
          .run(displayName, existing.id);
        existing.display_name = displayName;
      }
      return rowToUser(existing);
    }
    const id = crypto.randomUUID();
    const ts = this.now();
    this.db
      .prepare(
        "INSERT INTO users (id, device_id, email, display_name, created_at) VALUES (?, ?, ?, ?, ?)"
      )
      .run(id, deviceId, email ?? null, displayName ?? shortName(deviceId), ts);
    return { id, deviceId, email: email ?? null, displayName: displayName ?? shortName(deviceId), createdAt: ts };
  }

  // --- equipos ---

  createTeam(name: string, createdByDeviceId: string, mode: TeamMode = "internal"): Team {
    const creator = this.upsertUser(createdByDeviceId);
    const id = crypto.randomUUID();
    const inviteCode = genInviteCode();
    const ts = this.now();
    this.db
      .prepare(
        "INSERT INTO teams (id, name, invite_code, created_by, mode, created_at) VALUES (?, ?, ?, ?, ?, ?)"
      )
      .run(id, name, inviteCode, creator.id, mode, ts);
    this.addMember(id, creator.id, ts);
    return { id, name, inviteCode, createdBy: creator.id, mode, createdAt: ts };
  }

  teamByInvite(inviteCode: string): Team | null {
    const row = this.db
      .prepare("SELECT * FROM teams WHERE invite_code = ?")
      .get(inviteCode) as any;
    return row ? rowToTeam(row) : null;
  }

  joinTeam(inviteCode: string, deviceId: string, displayName?: string): { team: Team; user: User } {
    const team = this.teamByInvite(inviteCode);
    if (!team) {
      throw new HttpError(404, "Código de equipo no encontrado");
    }
    const user = this.upsertUser(deviceId, displayName);
    this.addMember(team.id, user.id, this.now());
    return { team, user };
  }

  private addMember(teamId: string, userId: string, ts: number): void {
    this.db
      .prepare(
        `INSERT INTO team_members (team_id, user_id, joined_at, active) VALUES (?, ?, ?, 1)
         ON CONFLICT(team_id, user_id) DO UPDATE SET active = 1`
      )
      .run(teamId, userId, ts);
  }

  memberCount(teamId: string): number {
    const row = this.db
      .prepare("SELECT COUNT(*) c FROM team_members WHERE team_id = ? AND active = 1")
      .get(teamId) as any;
    return row.c as number;
  }

  // --- sync de scores ---

  /** Inserta/actualiza los scores diarios que envía la extensión. */
  syncScores(inviteCode: string, deviceId: string, scores: SyncDailyScore[], displayName?: string): {
    team: Team;
    user: User;
    upserted: number;
  } {
    const team = this.teamByInvite(inviteCode);
    if (!team) {
      throw new HttpError(404, "Código de equipo no encontrado");
    }
    const user = this.upsertUser(deviceId, displayName);
    // Asegura pertenencia (un sync implica que el usuario participa en el equipo).
    this.addMember(team.id, user.id, this.now());

    const stmt = this.db.prepare(
      `INSERT INTO daily_scores (user_id, team_id, date, score, tokens_norm, sessions, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, team_id, date) DO UPDATE SET
         score = excluded.score,
         tokens_norm = excluded.tokens_norm,
         sessions = excluded.sessions,
         updated_at = excluded.updated_at`
    );
    const ts = this.now();
    let upserted = 0;
    for (const s of scores) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(s.date)) {
        continue;
      }
      stmt.run(
        user.id,
        team.id,
        s.date,
        Math.max(0, Math.round(s.score)),
        Math.max(0, Math.round(s.tokensNorm)),
        Math.max(0, Math.round(s.sessions)),
        ts
      );
      upserted++;
    }
    return { team, user, upserted };
  }

  // --- pote ---

  addToPot(teamId: string, amount: number, source: PotSource, weekId = currentWeekId()): void {
    this.db
      .prepare(
        "INSERT INTO pot_ledger (id, team_id, week_id, source, amount, created_at) VALUES (?, ?, ?, ?, ?, ?)"
      )
      .run(crypto.randomUUID(), teamId, weekId, source, Math.round(amount), this.now());
  }

  potForWeek(teamId: string, weekId: string): number {
    const row = this.db
      .prepare("SELECT COALESCE(SUM(amount),0) total FROM pot_ledger WHERE team_id = ? AND week_id = ?")
      .get(teamId, weekId) as any;
    return row.total as number;
  }

  // --- leaderboards ---

  /** Ranking dentro de un equipo para una semana (por código de invitación). */
  teamLeaderboard(inviteCode: string, weekId = currentWeekId()): TeamLeaderboard {
    const team = this.teamByInvite(inviteCode);
    if (!team) {
      throw new HttpError(404, "Código de equipo no encontrado");
    }
    return this.buildLeaderboard(team, weekId);
  }

  /** Ranking dentro de un equipo, a partir del objeto Team ya resuelto. */
  private buildLeaderboard(team: Team, weekId: string): TeamLeaderboard {
    const { startDate, endDate } = weekRange(weekId);
    const rows = this.db
      .prepare(
        `SELECT u.id userId, u.display_name displayName,
                SUM(d.score) weekScore,
                SUM(d.tokens_norm) tokensNorm,
                COUNT(DISTINCT d.date) activeDays
         FROM daily_scores d
         JOIN users u ON u.id = d.user_id
         WHERE d.team_id = ? AND d.date BETWEEN ? AND ?
         GROUP BY u.id
         ORDER BY weekScore DESC`
      )
      .all(team.id, startDate, endDate) as any[];

    const entries: LeaderboardEntry[] = rows.map((r) => ({
      userId: r.userId,
      displayName: r.displayName,
      weekScore: r.weekScore ?? 0,
      tokensNorm: r.tokensNorm ?? 0,
      activeDays: r.activeDays ?? 0,
    }));

    const members = this.memberCount(team.id);
    return {
      teamId: team.id,
      teamName: team.name,
      weekId,
      eligible: members >= 2, // regla: mínimo 2 miembros para optar al pote
      members,
      potCents: this.potForWeek(team.id, weekId),
      entries,
      projectedWinnerUserId: entries.length ? entries[0].userId : null,
    };
  }

  /** Liga global: ranking de equipos por Score agregado de la semana. */
  league(weekId = currentWeekId()): LeagueEntry[] {
    const { startDate, endDate } = weekRange(weekId);
    const rows = this.db
      .prepare(
        `SELECT t.id teamId, t.name teamName,
                COALESCE(SUM(d.score),0) weekScore,
                (SELECT COUNT(*) FROM team_members m WHERE m.team_id = t.id AND m.active = 1) members
         FROM teams t
         LEFT JOIN daily_scores d ON d.team_id = t.id AND d.date BETWEEN ? AND ?
         GROUP BY t.id
         ORDER BY weekScore DESC`
      )
      .all(startDate, endDate) as any[];
    return rows.map((r) => ({
      teamId: r.teamId,
      teamName: r.teamName,
      weekScore: r.weekScore ?? 0,
      members: r.members ?? 0,
    }));
  }

  /** Panorama completo de la semana para el dashboard de managers. */
  dashboard(weekId = currentWeekId()): DashboardData {
    const teamRows = this.db.prepare("SELECT * FROM teams").all() as any[];
    const teams = teamRows
      .map((r) => {
        const board = this.buildLeaderboard(rowToTeam(r), weekId);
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
      .sort((a, b) => b.weekScore - a.weekScore);

    const participants = (
      this.db
        .prepare("SELECT COUNT(DISTINCT user_id) c FROM team_members WHERE active = 1")
        .get() as any
    ).c as number;

    return {
      weekId,
      totals: {
        teams: teams.length,
        participants,
        potCents: teams.reduce((acc, t) => acc + t.potCents, 0),
      },
      teams,
    };
  }

  rawDb(): DatabaseSync {
    return this.db;
  }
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
    createdAt: r.created_at,
  };
}

function rowToTeam(r: any): Team {
  return {
    id: r.id,
    name: r.name,
    inviteCode: r.invite_code,
    createdBy: r.created_by,
    mode: r.mode,
    createdAt: r.created_at,
  };
}

function shortName(deviceId: string): string {
  return `dev-${deviceId.slice(0, 6)}`;
}

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // sin caracteres ambiguos
function genInviteCode(): string {
  const pick = () =>
    Array.from({ length: 4 }, () => CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)]).join("");
  return `${pick()}-${pick()}`;
}
