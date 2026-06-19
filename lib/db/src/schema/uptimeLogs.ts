import { pgTable, serial, integer, boolean, text, timestamp } from "drizzle-orm/pg-core";
import { monitorsTable } from "./monitors";

export const uptimeLogsTable = pgTable("uptime_logs", {
  id: serial("id").primaryKey(),
  monitorId: integer("monitor_id").notNull().references(() => monitorsTable.id, { onDelete: "cascade" }),
  status: integer("status").notNull(),
  responseTime: integer("response_time"),
  httpStatusCode: integer("http_status_code"),
  region: text("region"),
  isSlowResponse: boolean("is_slow_response"),
  error: text("error"),
  checkedAt: timestamp("checked_at").notNull().defaultNow(),
});

export type UptimeLog = typeof uptimeLogsTable.$inferSelect;
