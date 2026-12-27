import { randomInt } from "crypto";
import { z } from "zod";
import { and, asc, count, countDistinct, desc, eq, gt, inArray, lt, ne, notInArray } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  jammingContacts,
  jammingPayments,
  jammingQuestions,
  jammingRegistrations,
  jammings,
  type JammingAnswer,
} from "@/db/schema";
import { normalizeAnswerValue } from "@/lib/campaigns";
import { confirmationText, contactsOf, queueMessages } from "./messages";
import { createOrder, ensureCaptured, orderPayments, razorpayKeys, type RazorpayPayment } from "./razorpay";
import { sanitizeDescription } from "./sanitize";
import { DEFAULT_NAME_LABEL, DEFAULT_PHONE_LABEL, HOLD_MINUTES, computeStatus, type JammingStatus, type PublicJamming } from "./shared";
import { makeFormToken } from "./tokens";
import { registrationClosesOn, type JammingUpsertInput } from "./validators";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Database = typeof db | Tx;
export type Jamming = typeof jammings.$inferSelect;

/** An error whose message is safe to show to the person using the site. */
export class JammingError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

// ---------------------------------------------------------------------------
// Ids
// ---------------------------------------------------------------------------

const LOWER = "abcdefghjkmnpqrstuvwxyz23456789"; // no look-alike characters
const randomText = (length: number, alphabet = LOWER) =>
  Array.from({ length }, () => alphabet[randomInt(alphabet.length)]).join("");

export function makeSlug(title: string) {
  const base = title
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
    .replace(/-+$/, "");
  return `${base || "jamming"}-${randomText(4)}`;
}

const makeReference = () => `BJ-${randomText(7).toUpperCase()}`;

// ---------------------------------------------------------------------------
// Seats
// ---------------------------------------------------------------------------

export async function bookedCounts(jammingIds: string[], database: Database = db) {
  if (!jammingIds.length) return new Map<string, number>();
  const rows = await database
    .select({ jammingId: jammingRegistrations.jammingId, booked: count() })
    .from(jammingRegistrations)
    .where(and(inArray(jammingRegistrations.jammingId, jammingIds), eq(jammingRegistrations.status, "PARTICIPANT")))
    .groupBy(jammingRegistrations.jammingId);
  return new Map(rows.map((r) => [r.jammingId, r.booked]));
}

const bookedCount = async (jammingId: string, database: Database) =>
  (await bookedCounts([jammingId], database)).get(jammingId) ?? 0;

/** Seats reserved by other people who are in the middle of paying. Not counted as booked. */
async function heldSeats(jammingId: string, exceptRegistrationId: string, database: Database) {
  const [row] = await database
    .select({ held: countDistinct(jammingPayments.registrationId) })
    .from(jammingPayments)
    .innerJoin(jammingRegistrations, eq(jammingRegistrations.id, jammingPayments.registrationId))
    .where(
      and(
        eq(jammingPayments.jammingId, jammingId),
        eq(jammingPayments.status, "STARTED"),
        gt(jammingPayments.holdExpiresAt, new Date()),
        ne(jammingPayments.registrationId, exceptRegistrationId),
        ne(jammingRegistrations.status, "PARTICIPANT"),
      ),
    );
  return row?.held ?? 0;
}

/** Unfinished attempts whose hold ran out are shown as expired. */
export async function expireStaleAttempts() {
  await db
    .update(jammingPayments)
    .set({ status: "EXPIRED", endedAt: new Date() })
    .where(and(eq(jammingPayments.status, "STARTED"), lt(jammingPayments.holdExpiresAt, new Date())));
}

/** Row lock, so seat checks for one jamming happen one at a time. */
async function lockJamming(tx: Tx, id: string) {
  const [jamming] = await tx.select().from(jammings).where(eq(jammings.id, id)).for("update");
  if (!jamming) throw new JammingError("This jamming is no longer available.", 404);
  return jamming;
}

// ---------------------------------------------------------------------------
// Saved status
// ---------------------------------------------------------------------------

/**
 * Writes the status a jamming should have now, so screens hear about it through
 * realtime and lists can filter on it. Returns the new status if it changed.
 * Permission to register is still decided from the dates, not from this column.
 */
export async function syncStatus(tx: Tx, jammingId: string) {
  const jamming = await lockJamming(tx, jammingId);
  const next = computeStatus(jamming, await bookedCount(jammingId, tx));
  if (next === jamming.status) return null;
  await tx.update(jammings).set({ status: next, updatedAt: new Date() }).where(eq(jammings.id, jammingId));
  return next;
}

/** Run by the midnight cron. */
export async function syncAllStatuses() {
  const open = await db
    .select({ id: jammings.id })
    .from(jammings)
    .where(notInArray(jammings.status, ["DRAFT", "CANCELLED", "COMPLETED"]));

  let changed = 0;
  for (const { id } of open) {
    if (await db.transaction((tx) => syncStatus(tx, id))) changed += 1;
  }
  return { checked: open.length, changed };
}

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------

export const activeQuestions = (jammingId: string, database: Database = db) =>
  database
    .select()
    .from(jammingQuestions)
    .where(and(eq(jammingQuestions.jammingId, jammingId), eq(jammingQuestions.isDeleted, false)))
    .orderBy(asc(jammingQuestions.sortOrder));

export async function getJammingBundle(id: string) {
  const [jamming] = await db.select().from(jammings).where(eq(jammings.id, id)).limit(1);
  if (!jamming) return null;
  const [contacts, questions, booked] = await Promise.all([
    contactsOf(id),
    activeQuestions(id),
    bookedCount(id, db),
  ]);
  return { jamming, contacts, questions, booked, displayStatus: computeStatus(jamming, booked) };
}

export async function getPublicJamming(slug: string, isAdmin: boolean): Promise<PublicJamming | null> {
  const [jamming] = await db.select().from(jammings).where(eq(jammings.slug, slug)).limit(1);
  if (!jamming || (jamming.status === "DRAFT" && !isAdmin)) return null;

  const [contacts, questions, booked] = await Promise.all([
    contactsOf(jamming.id),
    activeQuestions(jamming.id),
    bookedCount(jamming.id, db),
  ]);
  const isPreview = jamming.status === "DRAFT";
  return {
    slug: jamming.slug,
    title: jamming.title,
    description: jamming.description,
    venue: jamming.venue,
    venueMapUrl: jamming.venueMapUrl,
    nameLabel: jamming.nameLabel || DEFAULT_NAME_LABEL,
    nameNote: jamming.nameNote,
    phoneLabel: jamming.phoneLabel || DEFAULT_PHONE_LABEL,
    phoneNote: jamming.phoneNote,
    showSocials: jamming.showSocials,
    eventStartsAt: jamming.eventStartsAt.toISOString(),
    eventEndsAt: jamming.eventEndsAt?.toISOString() ?? null,
    registrationOpensAt: jamming.registrationOpensAt.toISOString(),
    registrationClosesAt: jamming.registrationClosesAt.toISOString(),
    pricePaise: jamming.pricePaise,
    status: isPreview ? "ACTIVE" : computeStatus(jamming, booked),
    seatsLeft: jamming.slots === null ? null : Math.max(0, jamming.slots - booked),
    contacts,
    questions: questions.map((q) => ({
      id: q.id,
      prompt: q.prompt,
      note: q.note,
      questionType: q.questionType,
      isRequired: q.isRequired,
      config: q.config,
    })),
    isPreview,
    formToken: makeFormToken(),
  };
}

/** What the thank-you page shows to the person who just registered. */
export async function getConfirmation(slug: string, registrationId: string) {
  const [row] = await db
    .select({ person: jammingRegistrations, jamming: jammings })
    .from(jammingRegistrations)
    .innerJoin(jammings, eq(jammings.id, jammingRegistrations.jammingId))
    .where(and(eq(jammingRegistrations.id, registrationId), eq(jammings.slug, slug)))
    .limit(1);
  if (!row) return null;

  const [payment] = await db
    .select()
    .from(jammingPayments)
    .where(and(eq(jammingPayments.registrationId, registrationId), eq(jammingPayments.status, "PAID")))
    .orderBy(desc(jammingPayments.startedAt))
    .limit(1);

  const booked = row.person.status === "PARTICIPANT";
  // Paid but no seat: they need to hear a refund is coming
  if (!booked && payment?.refundStatus !== "PENDING") return null;
  return { ...row, payment: payment ?? null, booked };
}

// ---------------------------------------------------------------------------
// Admin writes
// ---------------------------------------------------------------------------

export function jammingValues(input: JammingUpsertInput) {
  return {
    title: input.title,
    description: sanitizeDescription(input.description),
    venue: input.hasVenue ? input.venue || null : null,
    venueMapUrl: input.hasVenue ? input.venueMapUrl || null : null,
    nameLabel: input.nameLabel,
    nameNote: input.nameNote || null,
    phoneLabel: input.phoneLabel,
    phoneNote: input.phoneNote || null,
    eventStartsAt: new Date(input.eventStartsAt),
    eventEndsAt: new Date(input.eventEndsAt),
    // Registration runs in whole days: from the start of one to the end of another
    registrationOpensAt: new Date(`${input.registrationOpensOn}T00:00:00+05:30`),
    registrationClosesAt: new Date(`${registrationClosesOn(input)}T23:59:59.999+05:30`),
    slots: input.slots ?? null,
    pricePaise: Math.round(input.price * 100),
    sendWhatsapp: input.sendWhatsapp,
    showSocials: input.showSocials,
  };
}

/**
 * Replaces contacts and updates questions. Removed questions are only hidden, so
 * answers already given keep their meaning.
 */
export async function saveStructure(tx: Tx, jammingId: string, input: JammingUpsertInput) {
  await tx.delete(jammingContacts).where(eq(jammingContacts.jammingId, jammingId));
  await tx.insert(jammingContacts).values(input.contacts.map((c, i) => ({ jammingId, sortOrder: i, ...c })));

  const existing = await tx
    .select({ id: jammingQuestions.id })
    .from(jammingQuestions)
    .where(eq(jammingQuestions.jammingId, jammingId));
  const known = new Set(existing.map((q) => q.id));
  await tx.update(jammingQuestions).set({ isDeleted: true }).where(eq(jammingQuestions.jammingId, jammingId));

  for (let i = 0; i < input.questions.length; i += 1) {
    const q = input.questions[i];
    const isChoice = q.questionType === "SINGLE_SELECT" || q.questionType === "MULTI_SELECT";
    const values = {
      jammingId,
      sortOrder: i,
      prompt: q.prompt,
      note: q.note || null,
      questionType: q.questionType as (typeof jammingQuestions.$inferInsert)["questionType"],
      isRequired: q.isRequired,
      config: isChoice ? { options: q.options } : q.questionType === "STAR_RATING" ? { maxRating: q.maxRating } : {},
      isDeleted: false,
    };
    if (q.id && known.has(q.id)) {
      await tx.update(jammingQuestions).set(values).where(eq(jammingQuestions.id, q.id));
    } else {
      await tx.insert(jammingQuestions).values(values);
    }
  }
}

// ---------------------------------------------------------------------------
// Public flow
// ---------------------------------------------------------------------------

export const CLOSED_MESSAGE: Record<Exclude<JammingStatus, "ACTIVE">, string> = {
  DRAFT: "Registrations have not started yet.",
  CANCELLED: "This jamming has been cancelled. We'll catch up again.",
  COMPLETED: "This jamming is completed.",
  PAUSED: "Registrations are paused for now.",
  SCHEDULED: "Registrations have not opened yet.",
  REGISTRATION_CLOSED: "Registrations are closed.",
  FULL: "Slots are filled.",
};

function assertOpen(jamming: Jamming, booked: number) {
  const status = computeStatus(jamming, booked);
  if (status !== "ACTIVE") throw new JammingError(CLOSED_MESSAGE[status]);
}

/** Turns a lead into a participant and queues the WhatsApp confirmation. */
async function confirmRegistration(tx: Tx, jamming: Jamming, registrationId: string, amountPaise: number) {
  const [person] = await tx
    .update(jammingRegistrations)
    .set({ status: "PARTICIPANT", amountPaise, confirmedAt: new Date(), cancelledAt: null, updatedAt: new Date() })
    .where(eq(jammingRegistrations.id, registrationId))
    .returning();

  if (jamming.sendWhatsapp) {
    const contacts = await contactsOf(jamming.id, tx);
    await queueMessages(
      jamming.id,
      [{ registrationId, phone: person.phone, body: confirmationText(jamming, contacts, person) }],
      tx,
    );
  }
  await syncStatus(tx, jamming.id); // the last seat turns it FULL
  return person;
}

function checkEmail(isRequired: boolean, value: unknown) {
  const text = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (!text) {
    return isRequired ? { ok: false as const, message: "This question is required" } : { ok: true as const, value: null };
  }
  return z.string().email().max(150).safeParse(text).success
    ? { ok: true as const, value: text }
    : { ok: false as const, message: "Enter a valid email" };
}

export type RegisterInput = {
  name: string;
  phone: string;
  answers: Record<string, unknown>;
};

/** Step 1: saves (or updates) the lead. Free jammings are confirmed straight away. */
export async function registerLead(slug: string, input: RegisterInput) {
  return db.transaction(async (tx) => {
    const [found] = await tx.select({ id: jammings.id }).from(jammings).where(eq(jammings.slug, slug)).limit(1);
    if (!found) throw new JammingError("This jamming is no longer available.", 404);
    const jamming = await lockJamming(tx, found.id);
    const booked = await bookedCount(jamming.id, tx);
    assertOpen(jamming, booked);

    const answers: JammingAnswer[] = [];
    const questions = await activeQuestions(jamming.id, tx);
    const emailQuestions = new Set(questions.filter((q) => q.questionType === "EMAIL").map((q) => q.id));
    for (const question of questions) {
      const check =
        question.questionType === "EMAIL"
          ? checkEmail(question.isRequired, input.answers[question.id])
          : normalizeAnswerValue(question, input.answers[question.id]);
      if (!check.ok) throw new JammingError(`${question.prompt}: ${check.message}`);
      if (typeof check.value === "string" && check.value.length > 2000) {
        throw new JammingError(`${question.prompt}: the answer is too long`);
      }
      answers.push({ questionId: question.id, prompt: question.prompt, value: check.value });
    }

    const [existing] = await tx
      .select()
      .from(jammingRegistrations)
      .where(and(eq(jammingRegistrations.jammingId, jamming.id), eq(jammingRegistrations.phone, input.phone)))
      .limit(1);

    // Nothing about a confirmed booking is shown or overwritten
    if (existing?.status === "PARTICIPANT") {
      throw new JammingError("This mobile number is already registered for this jamming.", 409);
    }

    // Answers to questions since removed from the form are kept, not overwritten
    const asked = new Set(answers.map((a) => a.questionId));
    const kept = (existing?.answers ?? []).filter((a) => !asked.has(a.questionId));
    // Kept on the record too, for search and payment prefill, when the form asks for it
    const email = answers.find((a) => emailQuestions.has(a.questionId) && typeof a.value === "string")?.value;
    const values = {
      name: input.name,
      email: (email as string | undefined)?.slice(0, 150) ?? existing?.email ?? null,
      answers: [...answers, ...kept],
      updatedAt: new Date(),
    };
    const [registration] = existing
      ? await tx
          .update(jammingRegistrations)
          .set({ ...values, status: "LEAD", cancelledAt: null })
          .where(eq(jammingRegistrations.id, existing.id))
          .returning()
      : await tx
          .insert(jammingRegistrations)
          .values({ ...values, jammingId: jamming.id, phone: input.phone, reference: makeReference() })
          .returning();

    if (jamming.pricePaise === 0) {
      await confirmRegistration(tx, jamming, registration.id, 0);
      return { jammingId: jamming.id, registration, confirmed: true };
    }
    return { jammingId: jamming.id, registration, confirmed: false };
  });
}

/** Step 2: reserves a seat, records the attempt and creates the Razorpay order. */
export async function startPayment(registrationId: string) {
  const keys = razorpayKeys();
  if (!keys) throw new JammingError("Online payment is not set up yet. Please contact the organiser.", 503);
  await expireStaleAttempts();

  const attempt = await db.transaction(async (tx) => {
    const [registration] = await tx
      .select()
      .from(jammingRegistrations)
      .where(eq(jammingRegistrations.id, registrationId))
      .limit(1);
    if (!registration) throw new JammingError("Please fill the form again.", 404);
    if (registration.status === "PARTICIPANT") throw new JammingError("You are already registered.", 409);

    const jamming = await lockJamming(tx, registration.jammingId);
    const booked = await bookedCount(jamming.id, tx);
    assertOpen(jamming, booked);
    if (jamming.slots !== null && booked + (await heldSeats(jamming.id, registration.id, tx)) >= jamming.slots) {
      throw new JammingError("The last seats are being booked right now. Please try again in a few minutes.", 409);
    }

    const [payment] = await tx
      .insert(jammingPayments)
      .values({
        jammingId: jamming.id,
        registrationId: registration.id,
        amountPaise: jamming.pricePaise,
        holdExpiresAt: new Date(Date.now() + HOLD_MINUTES * 60 * 1000),
      })
      .returning();
    return { payment, registration, jamming };
  });

  const { payment, registration, jamming } = attempt;
  try {
    // Outside the transaction: never hold a lock while waiting for another service
    const order = await createOrder(payment.amountPaise, registration.reference, {
      jamming: jamming.slug,
      reference: registration.reference,
    });
    await db.update(jammingPayments).set({ razorpayOrderId: order.id }).where(eq(jammingPayments.id, payment.id));
    return { keyId: keys.keyId, orderId: order.id, amountPaise: payment.amountPaise, title: jamming.title };
  } catch (err) {
    console.error("[Jamming] order creation failed:", err);
    await db
      .update(jammingPayments)
      .set({ status: "FAILED", endedAt: new Date(), failureReason: "Could not create the payment order" })
      .where(eq(jammingPayments.id, payment.id));
    throw new JammingError("Could not start the payment. Please try again.", 502);
  }
}

export type ConfirmResult = {
  outcome: "confirmed" | "refund";
  jammingId: string;
  reference: string;
  slug: string;
  registrationId: string;
};

/**
 * Records money received for an order. Safe to call any number of times: the
 * checkout callback, the webhook and the admin's check all end up here.
 */
export async function confirmPayment(payment: RazorpayPayment): Promise<ConfirmResult | null> {
  if (payment.status !== "captured") return null;

  return db.transaction(async (tx) => {
    const [found] = await tx
      .select()
      .from(jammingPayments)
      .where(eq(jammingPayments.razorpayOrderId, payment.order_id))
      .limit(1);
    if (!found) return null;

    const jamming = await lockJamming(tx, found.jammingId);
    // Read again now that the lock is held
    const [record] = await tx.select().from(jammingPayments).where(eq(jammingPayments.id, found.id));
    const [registration] = await tx
      .select()
      .from(jammingRegistrations)
      .where(eq(jammingRegistrations.id, record.registrationId));
    const result = { jammingId: jamming.id, reference: registration.reference, slug: jamming.slug, registrationId: registration.id };

    if (record.status === "PAID") {
      return { ...result, outcome: record.refundStatus === "NONE" ? ("confirmed" as const) : ("refund" as const) };
    }
    if (payment.amount !== record.amountPaise || payment.currency !== "INR") {
      console.error("[Jamming] amount mismatch for order", payment.order_id);
      return null;
    }

    // Paid twice, cancelled meanwhile, or the hold lapsed and the seats went
    const booked = await bookedCount(jamming.id, tx);
    const noSeat =
      registration.status === "PARTICIPANT" ||
      jamming.status === "CANCELLED" ||
      (jamming.slots !== null && booked >= jamming.slots);

    await tx
      .update(jammingPayments)
      .set({
        status: "PAID",
        razorpayPaymentId: payment.id,
        method: payment.method ?? null,
        failureReason: null,
        endedAt: new Date(),
        refundStatus: noSeat ? "PENDING" : "NONE",
      })
      .where(eq(jammingPayments.id, record.id));

    if (noSeat) return { ...result, outcome: "refund" as const };
    await confirmRegistration(tx, jamming, registration.id, record.amountPaise);
    return { ...result, outcome: "confirmed" as const };
  });
}

/** Asks Razorpay what really happened to an order, for payments stuck as unpaid. */
export async function reconcileOrder(orderId: string) {
  for (const item of await orderPayments(orderId)) {
    if (item.status !== "captured" && item.status !== "authorized") continue;
    const result = await confirmPayment(await ensureCaptured(item));
    if (result) return result;
  }
  return null;
}

/** The checkout window was closed, or a try inside it failed. */
export async function endAttempt(
  registrationId: string,
  orderId: string,
  event: "dismissed" | "failed",
  reason?: string,
) {
  const [payment] = await db
    .select()
    .from(jammingPayments)
    .where(and(eq(jammingPayments.razorpayOrderId, orderId), eq(jammingPayments.registrationId, registrationId)))
    .limit(1);
  if (!payment || payment.status === "PAID") return payment?.jammingId ?? null;

  const failureReason = reason?.slice(0, 300) || payment.failureReason;
  await db
    .update(jammingPayments)
    .set(
      event === "failed"
        ? { failureReason } // the window is still open and they may retry: keep the seat held
        : { status: failureReason ? "FAILED" : "DISMISSED", endedAt: new Date(), failureReason },
    )
    .where(and(eq(jammingPayments.id, payment.id), ne(jammingPayments.status, "PAID")));
  return payment.jammingId;
}
