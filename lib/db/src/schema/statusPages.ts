import { pgTable, serial, text, boolean, timestamp } from "drizzle-orm/pg-core";

export const statusPagesTable = pgTable("status_pages", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  description: text("description"),
  isPublic: boolean("is_public").notNull().default(true),
  monitorIds: text("monitor_ids").notNull().default("[]"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type StatusPage = typeof statusPagesTable.$inferSelect;
