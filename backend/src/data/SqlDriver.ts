/**
 * Interfaz mínima de acceso a SQL, async para soportar tanto SQLite (síncrono,
 * envuelto) como Postgres/D1 (asíncronos de verdad) sin tocar la lógica de `Repo`.
 *
 * Convención de placeholders: `?` posicional (estilo SQLite). El adaptador de
 * Postgres (T3.2) traducirá `?` -> `$1, $2, …` internamente.
 */
export interface SqlDriver {
  /** Ejecuta SQL sin parámetros (p. ej. migraciones con varias sentencias). */
  exec(sql: string): Promise<void>;
  /** INSERT/UPDATE/DELETE con parámetros posicionales. */
  run(sql: string, params?: unknown[]): Promise<void>;
  /** Devuelve la primera fila o undefined. */
  get<T = any>(sql: string, params?: unknown[]): Promise<T | undefined>;
  /** Devuelve todas las filas. */
  all<T = any>(sql: string, params?: unknown[]): Promise<T[]>;
  /** Cierra la conexión/recursos. */
  close(): Promise<void>;
}
