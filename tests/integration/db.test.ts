import { eq, sql as dsql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb } from "@/db/client";
import { runMigrations } from "@/db/migrate";
import { items } from "@/db/schema";

const url = process.env.DATABASE_URL_TEST;
if (!url) throw new Error("DATABASE_URL_TEST não definida (veja .env.example)");

const { db, sql } = createDb(url, { max: 1 });

beforeAll(async () => {
  // Banco de teste limpo a cada execução.
  await sql.unsafe(
    "DROP SCHEMA IF EXISTS public CASCADE; DROP SCHEMA IF EXISTS drizzle CASCADE; CREATE SCHEMA public;",
  );
  await runMigrations(url);
});

afterAll(async () => {
  await sql.end();
});

describe("banco (integração)", () => {
  it("aplica as migrations e faz upsert idempotente em items", async () => {
    const upsert = (status: string) =>
      db
        .insert(items)
        .values({ id: "item-1", connector: "MeuPluggy", status })
        .onConflictDoUpdate({ target: items.id, set: { status } });

    await upsert("UPDATING");
    await upsert("UPDATED");

    const rows = await db.select().from(items).where(eq(items.id, "item-1"));
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe("UPDATED");
  });

  it("conecta no Postgres", async () => {
    const [{ v }] = await db.execute<{ v: number }>(dsql`select 1 as v`);
    expect(v).toBe(1);
  });
});
