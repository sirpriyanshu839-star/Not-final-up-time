import { pgTable, serial, text, boolean, timestamp } from "drizzle-orm/pg-core";

export const integrationsTable = pgTable("integrations", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  type: text("type").notNull(),
  description: text("description").notNull().default(""),
  isAvailable: boolean("is_available").notNull().default(false),
  isConnected: boolean("is_connected").notNull().default(false),
  config: text("config"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type Integration = typeof integrationsTable.$inferSelect;
