import { Pool } from "pg";
import { SqlDriver } from "./SqlDriver";

/**
 * Traduce placeholders posicionales estilo SQLite (`?`) al estilo Postgres
 * (`$1, $2, …`). Exportado para poder testearlo sin una base de datos real.
 */
export function toPgPlaceholders(sql: string): string {
  let i = 0;
  return sql.replace(/\?/g, () => `$${++i}`);
}

/**
 * Driver Postgres (Supabase/Neon) sobre `pg`. Cumple la misma interfaz async
 * que SqliteDriver; el esquema y las queries de `Repo` son comunes a ambos
 * (alias citados para preservar el camelCase, ON CONFLICT estándar).
 */
export class PostgresDriver implements SqlDriver {
  private readonly pool: Pool;

  constructor(connectionString: string) {
    this.pool = new Pool({
      connectionString,
      // Los Postgres gestionados (Supabase/Neon) exigen TLS.
      ssl: { rejectUnauthorized: false },
      max: 5,
    });
  }

  async exec(sql: string): Promise<void> {
    await this.pool.query(sql);
  }

  async run(sql: string, params: unknown[] = []): Promise<void> {
    await this.pool.query(toPgPlaceholders(sql), params as any[]);
  }

  async get<T = any>(sql: string, params: unknown[] = []): Promise<T | undefined> {
    const res = await this.pool.query(toPgPlaceholders(sql), params as any[]);
    return res.rows[0] as T | undefined;
  }

  async all<T = any>(sql: string, params: unknown[] = []): Promise<T[]> {
    const res = await this.pool.query(toPgPlaceholders(sql), params as any[]);
    return res.rows as T[];
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}
