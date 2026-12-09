import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { env } from "@/env";
import * as schema from "./schema";

export type Database = PostgresJsDatabase<typeof schema>;

/**
 * Cria uma conexão. `prepare: false` mantém compatibilidade com PgBouncer em
 * modo transaction (recomendado para serverless na Vercel).
 */
export function createDb(url: string, opts: { max?: number } = {}) {
  const sql = postgres(url, { max: opts.max ?? 5, prepare: false });
  return { db: drizzle(sql, { schema }), sql };
}

// Reaproveita a conexão entre hot reloads (dev) e invocações quentes (serverless).
const globalForDb = globalThis as unknown as { __coinlyDb?: ReturnType<typeof createDb> };

export function getDb(): Database {
  globalForDb.__coinlyDb ??= createDb(env("db").DATABASE_URL);
  return globalForDb.__coinlyDb.db;
}
