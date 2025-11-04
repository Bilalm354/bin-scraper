import {
  boolean,
  integer,
  pgTable,
  serial,
  text,
  varchar,
  timestamp,
} from "drizzle-orm/pg-core";

export const usersTable = pgTable("users", {
  id: serial("id").primaryKey(),
  fullName: text("full_name").notNull(),
  phone: varchar("phone", { length: 256 }).notNull(),
  houseNumber: integer().notNull().default(1),
  postcode: varchar("postcode", { length: 256 }).notNull().default("TODO"),
  emailAddress: text("email_address"),
  isActive: boolean("is_active").default(false),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  nextMessageToSend: text("next_message_to_send"),
  binIsNextDueOnTimestamp: timestamp("bin_is_next_due_on_timestamp"),
  lastMessageSent: text("last_message_sent"),
  councilWebsite: text("council_website"),
  street: text("street"),
  city: text("city"),
});

// add postcodes/ council table?
