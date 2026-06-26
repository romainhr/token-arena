import * as path from "path";
import { PostgresDriver } from "./data/PostgresDriver";
import { SqlDriver } from "./data/SqlDriver";
import { SqliteDriver } from "./data/SqliteDriver";

/**
 * Esquema y factoría de la capa de datos.
 *
 * El esquema es SQL estándar (TEXT/INTEGER, ON CONFLICT … DO UPDATE) para que el
 * mismo migrate sirva en SQLite (piloto) y Postgres/D1 (T3.2/T3.4).
 */
export async function migrate(driver: SqlDriver): Promise<void> {
  await driver.exec(`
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

/** Abre un driver SQLite ya migrado. */
export async function openSqlite(dbPath?: string): Promise<SqlDriver> {
  const file = dbPath ?? path.join(process.cwd(), "tokenarena.db");
  const driver = new SqliteDriver(file);
  await migrate(driver);
  return driver;
}

/**
 * Abre el almacén de datos según el entorno:
 *  - DATABASE_URL definido  -> Postgres (Supabase/Neon) — producción/hosting gratis.
 *  - en otro caso           -> SQLite local (piloto/tests).
 * Pasar un dbPath explícito fuerza SQLite (útil para tests en memoria).
 */
export async function openStore(dbPath?: string): Promise<SqlDriver> {
  const url = process.env.DATABASE_URL;
  if (url && !dbPath) {
    const driver = new PostgresDriver(url);
    await migrate(driver);
    return driver;
  }
  return openSqlite(dbPath);
}
