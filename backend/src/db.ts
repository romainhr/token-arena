import { DatabaseSync } from "node:sqlite";
import * as path from "path";

/**
 * Capa de datos sobre node:sqlite (SQLite integrado en Node 24).
 *
 * Para el piloto interno SQLite basta y arranca sin servidor. El esquema y las
 * consultas son SQL estándar, de modo que migrar a PostgreSQL en la fase pública
 * (DESIGN.md §7) sea directo.
 */
export function openDb(dbPath?: string): DatabaseSync {
  const file = dbPath ?? path.join(process.cwd(), "tokenarena.db");
  const db = new DatabaseSync(file);
  db.exec("PRAGMA journal_mode = WAL;");
  migrate(db);
  return db;
}

function migrate(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      device_id TEXT UNIQUE NOT NULL,
      email TEXT,
      display_name TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS teams (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      invite_code TEXT UNIQUE NOT NULL,
      created_by TEXT NOT NULL,
      mode TEXT NOT NULL DEFAULT 'internal',
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS team_members (
      team_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      joined_at INTEGER NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      PRIMARY KEY (team_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS daily_scores (
      user_id TEXT NOT NULL,
      team_id TEXT NOT NULL,
      date TEXT NOT NULL,
      score INTEGER NOT NULL,
      tokens_norm INTEGER NOT NULL,
      sessions INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      PRIMARY KEY (user_id, team_id, date)
    );

    CREATE TABLE IF NOT EXISTS pot_ledger (
      id TEXT PRIMARY KEY,
      team_id TEXT NOT NULL,
      week_id TEXT NOT NULL,
      source TEXT NOT NULL,
      amount INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS weekly_results (
      team_id TEXT NOT NULL,
      week_id TEXT NOT NULL,
      winner_user_id TEXT,
      pot_awarded INTEGER NOT NULL,
      closed_at INTEGER NOT NULL,
      PRIMARY KEY (team_id, week_id)
    );

    CREATE INDEX IF NOT EXISTS idx_daily_team_date ON daily_scores (team_id, date);
    CREATE INDEX IF NOT EXISTS idx_pot_team_week ON pot_ledger (team_id, week_id);
  `);
}
