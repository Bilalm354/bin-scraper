import {
  boolean,
  date,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core";

export const usersTable = pgTable(
  "users",
  {
    id: serial("id").primaryKey(),
    fullName: text("full_name").notNull(),
    phone: varchar("phone", { length: 256 }).notNull(),
    houseNumber: text("houseNumber").notNull().default("1"),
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
    councilSlug: text("council_slug"),
    uprn: text("uprn"),
    addressKey: text("address_key"),
    phoneVerifiedAt: timestamp("phone_verified_at"),
    consentGivenAt: timestamp("consent_given_at"),
    unsubscribedAt: timestamp("unsubscribed_at"),
    manageToken: text("manage_token").unique(),
    expectedWeekday: integer("expected_weekday"),
    signupSource: text("signup_source"),
    signupReferrer: text("signup_referrer"),
    signupLandingPath: text("signup_landing_path"),
    /** Their own answer to "How did you hear about us?". */
    heardFrom: text("heard_from"),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    index("users_address_key_idx").on(table.addressKey),
    index("users_council_slug_idx").on(table.councilSlug),
    index("users_active_idx").on(table.isActive),
  ]
);

export const upcomingCollectionsTable = pgTable(
  "upcoming_collections",
  {
    id: serial("id").primaryKey(),
    addressKey: text("address_key").notNull(),
    councilSlug: text("council_slug").notNull(),
    collectionDate: date("collection_date", { mode: "string" }).notNull(),
    binTypes: text("bin_types").array().notNull(),
    source: text("source").notNull(),
    fetchedAt: timestamp("fetched_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("upcoming_collections_addr_date_uidx").on(
      table.addressKey,
      table.collectionDate
    ),
    index("upcoming_collections_date_idx").on(table.collectionDate),
  ]
);

export const recurrenceRulesTable = pgTable(
  "recurrence_rules",
  {
    id: serial("id").primaryKey(),
    addressKey: text("address_key").notNull(),
    councilSlug: text("council_slug").notNull(),
    binType: text("bin_type").notNull(),
    anchorDate: date("anchor_date", { mode: "string" }).notNull(),
    intervalDays: integer("interval_days").notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    notes: text("notes"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("recurrence_rules_address_key_idx").on(table.addressKey),
    index("recurrence_rules_council_slug_idx").on(table.councilSlug),
  ]
);

export const holidayOverridesTable = pgTable(
  "holiday_overrides",
  {
    id: serial("id").primaryKey(),
    councilSlug: text("council_slug").notNull(),
    originalDate: date("original_date", { mode: "string" }).notNull(),
    revisedDate: date("revised_date", { mode: "string" }).notNull(),
    binType: text("bin_type"),
    reason: text("reason"),
    verifiedAt: timestamp("verified_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("holiday_overrides_council_orig_idx").on(
      table.councilSlug,
      table.originalDate
    ),
  ]
);

export const notificationLogsTable = pgTable(
  "notification_logs",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    collectionDate: date("collection_date", { mode: "string" }).notNull(),
    reportToken: text("report_token").notNull().unique(),
    message: text("message").notNull(),
    mode: text("mode").notNull(),
    status: text("status").notNull(),
    segments: integer("segments").notNull().default(1),
    binCount: integer("bin_count"),
    providerMessageId: text("provider_message_id"),
    error: text("error"),
    /** "delivered", "not_delivered" or "pending"; null until checked. */
    deliveryStatus: text("delivery_status"),
    deliveryCheckedAt: timestamp("delivery_checked_at"),
    sentAt: timestamp("sent_at").defaultNow().notNull(),
  },
  (table) => [
    index("notification_logs_user_date_idx").on(
      table.userId,
      table.collectionDate
    ),
  ]
);

export const feedbackReportsTable = pgTable(
  "feedback_reports",
  {
    id: serial("id").primaryKey(),
    notificationLogId: integer("notification_log_id").references(
      () => notificationLogsTable.id,
      { onDelete: "set null" }
    ),
    userId: integer("user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    councilSlug: text("council_slug"),
    collectionDate: date("collection_date", { mode: "string" }),
    category: text("category").notNull(),
    note: text("note"),
    githubIssueUrl: text("github_issue_url"),
    resolvedAt: timestamp("resolved_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("feedback_reports_user_idx").on(table.userId)]
);

export const smsVerificationsTable = pgTable(
  "sms_verifications",
  {
    id: serial("id").primaryKey(),
    phoneHash: text("phone_hash").notNull(),
    codeHash: text("code_hash").notNull(),
    expiresAt: timestamp("expires_at").notNull(),
    attempts: integer("attempts").notNull().default(0),
    verifiedAt: timestamp("verified_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("sms_verifications_phone_created_idx").on(
      table.phoneHash,
      table.createdAt
    ),
  ]
);

/** Sign-up attempts stopped by the bot check. Only the time is stored. */
export const botCheckBlocksTable = pgTable(
  "bot_check_blocks",
  {
    id: serial("id").primaryKey(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("bot_check_blocks_created_idx").on(table.createdAt)]
);

/** Anonymous visits: where they came from, never who. */
export const siteVisitsTable = pgTable(
  "site_visits",
  {
    id: serial("id").primaryKey(),
    source: text("source").notNull(),
    referrerHost: text("referrer_host"),
    landingPath: text("landing_path").notNull(),
    device: text("device").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("site_visits_created_idx").on(table.createdAt)]
);

/** Our own errors, redacted, kept for 30 days. */
export const appErrorsTable = pgTable(
  "app_errors",
  {
    id: serial("id").primaryKey(),
    message: text("message").notNull(),
    detail: text("detail"),
    userId: integer("user_id").references(() => usersTable.id, {
      onDelete: "cascade",
    }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("app_errors_created_idx").on(table.createdAt)]
);

export const syncRunsTable = pgTable(
  "sync_runs",
  {
    id: serial("id").primaryKey(),
    addressKey: text("address_key").notNull(),
    councilSlug: text("council_slug").notNull(),
    provider: text("provider").notNull(),
    status: text("status").notNull(),
    error: text("error"),
    durationMs: integer("duration_ms"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("sync_runs_council_created_idx").on(
      table.councilSlug,
      table.createdAt
    ),
  ]
);
