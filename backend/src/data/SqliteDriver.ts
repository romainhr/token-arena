import { DatabaseSync } from "node:sqlite";
import { SqlDriver } from "./SqlDriver";

/**
 * Driver SQLite sobre node:sqlite (integrado en Node 24). node:sqlite es
 * síncrono; lo envolvemos en promesas para cumplir la interfaz async común.
 */
export class SqliteDriver implements SqlDriver {
  private readonly db: DatabaseSync;

  constructor(path: string) {
    this.db = new DatabaseSync(path);
    this.db.exec("PRAGMA journal_mode = WAL;");
  }

  async exec(sql: string): Promise<void> {
    this.db.exec(sql);
  }

  async run(sql: string, params: unknown[] = []): Promise<void> {
    this.db.prepare(sql).run(...(params as any[]));
  }

  async get<T = any>(sql: string, params: unknown[] = []): Promise<T | undefined> {
    return this.db.prepare(sql).get(...(params as any[])) as T | undefined;
  }

  async all<T = any>(sql: string, params: unknown[] = []): Promise<T[]> {
    return this.db.prepare(sql).all(...(params as any[])) as T[];
  }

  async close(): Promise<void> {
    this.db.close();
  }
}
