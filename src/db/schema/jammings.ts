import {
  pgTable,
  pgEnum,
  uuid,
  varchar,
  text,
  timestamp,
  boolean,
  jsonb,
  integer,
  index,
  uniqueIndex,
  primaryKey,
} from "drizzle-orm/pg-core";
import { users } from "./users";

// Bhajan Jamming: a self-contained module. All money is stored in paise.

const tz = (name: string) => timestamp(name, { withTimezone: true });

/** Only what the admin chooses. Scheduled / Full / Closed / Completed are calculated. */
export const jammingStatusEnum = pgEnum("jamming_status", [
  "DRAFT",
  "ACTIVE",
  "PAUSED",
  "CANCELLED",
  "SCHEDULED",
  "FULL",
  "REGISTRATION_CLOSED",
  "COMPLETED",
]);
export const jammingQuestionTypeEnum = pgEnum("jamming_question_type", [
  "SHORT_ANSWER",
  "LONG_ANSWER",
  "DATE",
  "NUMBER",
  "STAR_RATING",
  "SINGLE_SELECT",
  "MULTI_SELECT",
  "URL",
  "EMAIL",
]);
export const jammingRegistrationStatusEnum = pgEnum("jamming_registration_status", [
  "LEAD",
  "PARTICIPANT",
  "CANCELLED",
]);
export const jammingPaymentStatusEnum = pgEnum("jamming_payment_status", [
  "STARTED",
  "PAID",
  "FAILED",
  "DISMISSED",
  "EXPIRED",
]);
export const jammingRefundStatusEnum = pgEnum("jamming_refund_status", ["NONE", "PENDING", "REFUNDED"]);
export const jammingMessageStatusEnum = pgEnum("jamming_message_status", [
  "PENDING",
  "SENDING",
  "SENT",
  "FAILED",
]);

export const jammings = pgTable("jammings", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: varchar("slug", { length: 80 }).notNull().unique(),
  title: varchar("title", { length: 200 }).notNull(),
  description: text("description"),
  venue: varchar("venue", { length: 300 }),
  venueMapUrl: varchar("venue_map_url", { length: 600 }),
  // The two questions that are always asked. Empty means the default wording.
  nameLabel: varchar("name_label", { length: 300 }),
  nameNote: varchar("name_note", { length: 500 }),
  phoneLabel: varchar("phone_label", { length: 300 }),
  phoneNote: varchar("phone_note", { length: 500 }),
  eventStartsAt: tz("event_starts_at").notNull(),
  eventEndsAt: tz("event_ends_at"),
  registrationOpensAt: tz("registration_opens_at").notNull(),
  registrationClosesAt: tz("registration_closes_at").notNull(),
  /** null means unlimited */
  slots: integer("slots"),
  pricePaise: integer("price_paise").default(0).notNull(),
  sendWhatsapp: boolean("send_whatsapp").default(true).notNull(),
  showSocials: boolean("show_socials").default(true).notNull(),
  status: jammingStatusEnum("status").default("DRAFT").notNull(),
  /** The team's Google Sheet for leads and participants */
  sheetUrl: varchar("sheet_url", { length: 500 }),
  sheetSyncedAt: tz("sheet_synced_at"),
  /** Set while a sync is running, so two never append the same rows */
  sheetSyncStartedAt: tz("sheet_sync_started_at"),
  cancelledAt: tz("cancelled_at"),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: tz("created_at").defaultNow().notNull(),
  updatedAt: tz("updated_at").defaultNow().notNull(),
});

export const jammingContacts = pgTable(
  "jamming_contacts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    jammingId: uuid("jamming_id")
      .notNull()
      .references(() => jammings.id, { onDelete: "cascade" }),
    sortOrder: integer("sort_order").default(0).notNull(),
    name: varchar("name", { length: 120 }).notNull(),
    phone: varchar("phone", { length: 20 }).notNull(),
  },
  (t) => [index("jamming_contacts_jamming_idx").on(t.jammingId)],
);

export const jammingQuestions = pgTable(
  "jamming_questions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    jammingId: uuid("jamming_id")
      .notNull()
      .references(() => jammings.id, { onDelete: "cascade" }),
    sortOrder: integer("sort_order").default(0).notNull(),
    prompt: varchar("prompt", { length: 300 }).notNull(),
    note: varchar("note", { length: 500 }),
    questionType: jammingQuestionTypeEnum("question_type").notNull(),
    isRequired: boolean("is_required").default(false).notNull(),
    config: jsonb("config").$type<{ options?: string[]; maxRating?: number }>().default({}).notNull(),
    isDeleted: boolean("is_deleted").default(false).notNull(),
  },
  (t) => [index("jamming_questions_jamming_idx").on(t.jammingId)],
);

/** Answers keep the question wording, so later edits don't change what people answered. */
export type JammingAnswer = { questionId: string; prompt: string; value: unknown };

/** One person per jamming and mobile number: a lead until payment makes them a participant. */
export const jammingRegistrations = pgTable(
  "jamming_registrations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    jammingId: uuid("jamming_id")
      .notNull()
      .references(() => jammings.id, { onDelete: "cascade" }),
    reference: varchar("reference", { length: 12 }).notNull().unique(),
    name: varchar("name", { length: 120 }).notNull(),
    email: varchar("email", { length: 150 }),
    /** digits only, with country code */
    phone: varchar("phone", { length: 20 }).notNull(),
    status: jammingRegistrationStatusEnum("status").default("LEAD").notNull(),
    answers: jsonb("answers").$type<JammingAnswer[]>().default([]).notNull(),
    amountPaise: integer("amount_paise"),
    confirmedAt: tz("confirmed_at"),
    cancelledAt: tz("cancelled_at"),
    createdAt: tz("created_at").defaultNow().notNull(),
    updatedAt: tz("updated_at").defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("jamming_registrations_phone_uq").on(t.jammingId, t.phone),
    index("jamming_registrations_status_idx").on(t.jammingId, t.status),
  ],
);

/** One row per press of Pay: the attempt history, and the refund record. */
export const jammingPayments = pgTable(
  "jamming_payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    jammingId: uuid("jamming_id")
      .notNull()
      .references(() => jammings.id, { onDelete: "cascade" }),
    registrationId: uuid("registration_id")
      .notNull()
      .references(() => jammingRegistrations.id, { onDelete: "cascade" }),
    amountPaise: integer("amount_paise").notNull(),
    status: jammingPaymentStatusEnum("status").default("STARTED").notNull(),
    razorpayOrderId: varchar("razorpay_order_id", { length: 40 }).unique(),
    razorpayPaymentId: varchar("razorpay_payment_id", { length: 40 }),
    method: varchar("method", { length: 30 }),
    failureReason: varchar("failure_reason", { length: 300 }),
    startedAt: tz("started_at").defaultNow().notNull(),
    endedAt: tz("ended_at"),
    holdExpiresAt: tz("hold_expires_at").notNull(),
    refundStatus: jammingRefundStatusEnum("refund_status").default("NONE").notNull(),
    refundReference: varchar("refund_reference", { length: 100 }),
    refundedAt: tz("refunded_at"),
  },
  (t) => [
    index("jamming_payments_jamming_idx").on(t.jammingId, t.status),
    index("jamming_payments_registration_idx").on(t.registrationId),
  ],
);

/** WhatsApp queue, so bulk notices can be sent in batches and retried. */
export const jammingMessages = pgTable(
  "jamming_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    jammingId: uuid("jamming_id")
      .notNull()
      .references(() => jammings.id, { onDelete: "cascade" }),
    registrationId: uuid("registration_id").references(() => jammingRegistrations.id, { onDelete: "cascade" }),
    phone: varchar("phone", { length: 20 }).notNull(),
    body: text("body").notNull(),
    status: jammingMessageStatusEnum("status").default("PENDING").notNull(),
    error: varchar("error", { length: 300 }),
    createdAt: tz("created_at").defaultNow().notNull(),
    claimedAt: tz("claimed_at"),
    sentAt: tz("sent_at"),
  },
  (t) => [index("jamming_messages_status_idx").on(t.jammingId, t.status)],
);

/** Request counters for spam control. No `id` column, so it stays private to the server. */
export const jammingRateLimits = pgTable(
  "jamming_rate_limits",
  {
    key: varchar("key", { length: 120 }).notNull(),
    windowStart: tz("window_start").notNull(),
    hits: integer("hits").default(1).notNull(),
  },
  (t) => [primaryKey({ columns: [t.key, t.windowStart] })],
);
