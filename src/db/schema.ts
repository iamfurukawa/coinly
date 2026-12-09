import { pgTable, text, timestamp } from "drizzle-orm/pg-core";

/**
 * Schema inicial (Fase 0). O modelo completo será definido e validado na Fase 1
 * — ver docs/DATA-MODEL.md.
 */

/** Item da Pluggy (uma conexão, ex.: MeuPluggy). `id` é o id da Pluggy. */
export const items = pgTable("items", {
  id: text("id").primaryKey(),
  connector: text("connector"),
  status: text("status"),
  lastSuccessfulSyncAt: timestamp("last_successful_sync_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});
