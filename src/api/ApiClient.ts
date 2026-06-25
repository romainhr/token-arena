/** Cliente de lectura del backend (leaderboard + liga) para el panel. */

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
  eligible: boolean;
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

export class ApiClient {
  constructor(private readonly serverUrl: string) {}

  get isOffline(): boolean {
    return !this.serverUrl;
  }

  private base(): string {
    return this.serverUrl.replace(/\/$/, "");
  }

  async leaderboard(teamCode: string): Promise<TeamLeaderboard | null> {
    if (this.isOffline || !teamCode) {
      return null;
    }
    try {
      const res = await fetch(`${this.base()}/v1/teams/${encodeURIComponent(teamCode)}/leaderboard`);
      if (!res.ok) {
        return null;
      }
      return (await res.json()) as TeamLeaderboard;
    } catch {
      return null;
    }
  }

  async league(): Promise<LeagueEntry[]> {
    if (this.isOffline) {
      return [];
    }
    try {
      const res = await fetch(`${this.base()}/v1/league`);
      if (!res.ok) {
        return [];
      }
      return (await res.json()) as LeagueEntry[];
    } catch {
      return [];
    }
  }
}
