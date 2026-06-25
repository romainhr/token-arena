/** Tipos del backend. Reflejan el modelo de datos de DESIGN.md §8. */

export type TeamMode = "internal" | "public";
export type PotSource = "company" | "ad-sim" | "ad-real";

export interface User {
  id: string;
  deviceId: string;
  email: string | null;
  displayName: string;
  createdAt: number;
}

export interface Team {
  id: string;
  name: string;
  inviteCode: string;
  createdBy: string;
  mode: TeamMode;
  createdAt: number;
}

/** Payload de sync que envía la extensión (solo agregados — DESIGN.md §5). */
export interface SyncDailyScore {
  date: string; // YYYY-MM-DD
  score: number;
  tokensNorm: number;
  sessions: number;
}

export interface SyncRequest {
  teamCode: string;
  deviceId: string;
  displayName?: string;
  scores: SyncDailyScore[];
}

export interface LeaderboardEntry {
  userId: string;
  displayName: string;
  weekScore: number;
  tokensNorm: number;
  activeDays: number;
}

export interface TeamLeaderboard {
  teamId: string;
  teamName: string;
  weekId: string;
  eligible: boolean; // true si el equipo tiene >= 2 miembros
  members: number;
  potCents: number;
  entries: LeaderboardEntry[];
  projectedWinnerUserId: string | null;
}

export interface LeagueEntry {
  teamId: string;
  teamName: string;
  weekScore: number;
  members: number;
}

export interface DashboardTeam {
  teamId: string;
  teamName: string;
  members: number;
  eligible: boolean;
  potCents: number;
  weekScore: number;
  projectedWinner: { displayName: string; weekScore: number } | null;
  entries: LeaderboardEntry[];
}

export interface DashboardData {
  weekId: string;
  totals: { teams: number; participants: number; potCents: number };
  teams: DashboardTeam[];
}
