import { pgTable, serial, integer, boolean, text, timestamp } from "drizzle-orm/pg-core";
import { monitorsTable } from "./monitors";

export const incidentsTable = pgTable("incidents", {
  id: serial("id").primaryKey(),
  monitorId: integer("monitor_id").notNull().references(() => monitorsTable.id, { onDelete: "cascade" }),
  startedAt: timestamp("started_at").notNull().defaultNow(),
  resolvedAt: timestamp("resolved_at"),
  resolved: boolean("resolved").notNull().default(false),
  cause: text("cause"),
});

export type Incident = typeof incidentsTable.$inferSelect;
