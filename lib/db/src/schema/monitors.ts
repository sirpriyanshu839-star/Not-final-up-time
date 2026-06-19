import { pgTable, serial, text, integer, boolean, timestamp, real } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const monitorsTable = pgTable("monitors", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  type: text("type").notNull().$type<"http" | "port" | "ping" | "keyword" | "api" | "udp">(),
  target: text("target").notNull(),
  port: integer("port"),
  interval: integer("interval").notNull().default(60),
  status: text("status").notNull().default("pending").$type<"up" | "down" | "paused" | "pending">(),
  httpMethod: text("http_method"),
  keyword: text("keyword"),
  keywordExists: boolean("keyword_exists"),
  customHeaders: text("custom_headers"),
  requestBody: text("request_body"),
  responseTimeThreshold: integer("response_time_threshold"),
  regions: text("regions"),
  sslExpiresAt: text("ssl_expires_at"),
  domainExpiresAt: text("domain_expires_at"),
  lastCheckedAt: timestamp("last_checked_at"),
  lastResponseTime: integer("last_response_time"),
  uptime24h: real("uptime_24h"),
  uptime7d: real("uptime_7d"),
  uptime30d: real("uptime_30d"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at"),
});

export const insertMonitorSchema = createInsertSchema(monitorsTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  lastCheckedAt: true,
  sslExpiresAt: true,
  domainExpiresAt: true,
  uptime24h: true,
  uptime7d: true,
  uptime30d: true,
});

export type InsertMonitor = z.infer<typeof insertMonitorSchema>;
export type Monitor = typeof monitorsTable.$inferSelect;
