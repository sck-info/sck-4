import { and, count, eq, inArray, lt, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { jammingContacts, jammingMessages, jammings } from "@/db/schema";
import { sendTextMessage, WhatsAppDailyLimitError, WhatsAppRateLimitError } from "@/lib/whatsapp";
import { formatDay, formatClock, formatPrice, jammingPath } from "./shared";

type Jamming = typeof jammings.$inferSelect;
type Contact = { name: string; phone: string };
type Person = { id: string; name: string; phone: string; reference: string; amountPaise: number | null };

const baseUrl = () => (process.env.NEXT_PUBLIC_APP_URL || "https://www.sharathkancherla.com").replace(/\/$/, "");

const SIGNATURE = "\n\nWarm regards,\nSharath Kancherla Team";

/** Drops the lines that do not apply and signs off. */
const compose = (lines: (string | null)[]) => lines.filter((line) => line !== null).join("\n") + SIGNATURE;

function details(jamming: Jamming, contacts: Contact[]) {
  return [
    `*${jamming.title}*`,
    `Date: ${formatDay(jamming.eventStartsAt)}`,
    `Time: ${formatClock(jamming.eventStartsAt)}${jamming.eventEndsAt ? ` to ${formatClock(jamming.eventEndsAt)}` : ""} IST`,
    jamming.venue ? `Venue: ${jamming.venue}` : null,
    jamming.venueMapUrl ? `Map: ${jamming.venueMapUrl}` : null,
    "",
    `Details: ${baseUrl()}${jammingPath(jamming.slug)}`,
    contacts.length ? "\nContact:" : null,
    ...contacts.map((c) => `• ${c.name}: +${c.phone}`),
  ].filter((line) => line !== null);
}

export function confirmationText(jamming: Jamming, contacts: Contact[], person: Person) {
  return compose([
    `Hi ${person.name} 👋`,
    "",
    "Your slot is booked.",
    "",
    ...details(jamming, contacts),
    "",
    `Booking reference: ${person.reference}`,
    person.amountPaise ? `Amount paid: ${formatPrice(person.amountPaise)}` : null,
  ]);
}

export function cancellationText(jamming: Jamming, contacts: Contact[], person: Person) {
  return compose([
    `Hi ${person.name} 👋`,
    "",
    `We are sorry, *${jamming.title}* on ${formatDay(jamming.eventStartsAt)} has been cancelled.`,
    person.amountPaise ? `Your payment of ${formatPrice(person.amountPaise)} will be refunded.` : null,
    "",
    "We will catch up again soon.",
    contacts.length ? "\nContact:" : null,
    ...contacts.map((c) => `• ${c.name}: +${c.phone}`),
  ]);
}

export function updateText(jamming: Jamming, contacts: Contact[], person: Person) {
  return compose([`Hi ${person.name} 👋`, "", "The details of your jamming have changed.", "", ...details(jamming, contacts)]);
}

export async function contactsOf(jammingId: string, database: Pick<typeof db, "select"> = db) {
  return database
    .select({ name: jammingContacts.name, phone: jammingContacts.phone })
    .from(jammingContacts)
    .where(eq(jammingContacts.jammingId, jammingId))
    .orderBy(jammingContacts.sortOrder);
}

export async function queueMessages(
  jammingId: string,
  items: { registrationId: string; phone: string; body: string }[],
  database: Pick<typeof db, "insert"> = db,
) {
  if (items.length) await database.insert(jammingMessages).values(items.map((item) => ({ jammingId, ...item })));
}

const BATCH = 15;
const STALE_MS = 5 * 60 * 1000;

/**
 * Sends one batch of queued messages. Rows are claimed first, so two runs never
 * send the same message twice.
 */
export async function dispatchMessages(jammingId: string) {
  const claimable = db
    .select({ id: jammingMessages.id })
    .from(jammingMessages)
    .where(
      and(
        eq(jammingMessages.jammingId, jammingId),
        or(
          eq(jammingMessages.status, "PENDING"),
          // left behind by a run that was cut off
          and(eq(jammingMessages.status, "SENDING"), lt(jammingMessages.claimedAt, new Date(Date.now() - STALE_MS))),
        ),
      ),
    )
    .limit(BATCH)
    .for("update", { skipLocked: true });

  const batch = await db
    .update(jammingMessages)
    .set({ status: "SENDING", claimedAt: new Date() })
    .where(inArray(jammingMessages.id, claimable))
    .returning();

  for (let i = 0; i < batch.length; i += 1) {
    const message = batch[i];
    try {
      const result = await sendTextMessage(message.phone, message.body);
      if (result.success === false || result.ok === false) throw new Error("Gateway did not accept the message");
      await db
        .update(jammingMessages)
        .set({ status: "SENT", sentAt: new Date(), error: null })
        .where(eq(jammingMessages.id, message.id));
    } catch (err) {
      const limited = err instanceof WhatsAppRateLimitError || err instanceof WhatsAppDailyLimitError;
      const rest = limited ? batch.slice(i).map((m) => m.id) : [message.id];
      await db
        .update(jammingMessages)
        .set({
          // limits are temporary: leave those waiting instead of marking them failed
          status: limited ? "PENDING" : "FAILED",
          error: (err instanceof Error ? err.message : "Send failed").slice(0, 300),
        })
        .where(inArray(jammingMessages.id, rest));
      if (limited) break;
    }
    if (i < batch.length - 1) await new Promise((resolve) => setTimeout(resolve, 700));
  }
}

export async function retryFailedMessages(jammingId: string) {
  await db
    .update(jammingMessages)
    .set({ status: "PENDING", error: null })
    .where(and(eq(jammingMessages.jammingId, jammingId), eq(jammingMessages.status, "FAILED")));
}

export async function messageCounts(jammingIds: string[]) {
  if (!jammingIds.length) return new Map<string, { pending: number; failed: number }>();
  const rows = await db
    .select({
      jammingId: jammingMessages.jammingId,
      pending: count(sql`case when ${jammingMessages.status} in ('PENDING','SENDING') then 1 end`),
      failed: count(sql`case when ${jammingMessages.status} = 'FAILED' then 1 end`),
    })
    .from(jammingMessages)
    .where(inArray(jammingMessages.jammingId, jammingIds))
    .groupBy(jammingMessages.jammingId);
  return new Map(rows.map((r) => [r.jammingId, { pending: r.pending, failed: r.failed }]));
}
