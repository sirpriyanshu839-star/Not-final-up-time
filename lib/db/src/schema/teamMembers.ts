import { pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";

export const teamMembersTable = pgTable("team_members", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  role: text("role").notNull().default("member").$type<"owner" | "member">(),
  joinedAt: timestamp("joined_at").notNull().defaultNow(),
});

export type TeamMember = typeof teamMembersTable.$inferSelect;
