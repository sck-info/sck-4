import { after, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  jammingContacts,
  jammingMessages,
  jammingPayments,
  jammingQuestions,
  jammingRegistrations,
  jammings,
} from "@/db/schema";
import { adminOnly, fail, isUuid, readJson } from "@/lib/jamming/http";
import {
  cancellationText,
  contactsOf,
  dispatchMessages,
  queueMessages,
  retryFailedMessages,
} from "@/lib/jamming/messages";
import { activeQuestions, makeSlug, syncStatus } from "@/lib/jamming/server";

type Context = { params: Promise<{ id: string }> };

export async function POST(req: Request, { params }: Context) {
  return adminOnly(async (userId) => {
    const { id } = await params;
    if (!isUuid(id)) return fail("Jamming not found", 404);
    const { action, notify } = await readJson(req);
    const [jamming] = await db.select().from(jammings).where(eq(jammings.id, id)).limit(1);
    if (!jamming) return fail("Jamming not found", 404);

    const done = (extra: Record<string, unknown> = {}) => NextResponse.json({ success: true, ...extra });

    if (action === "send-messages") {
      await retryFailedMessages(id);
      after(() => dispatchMessages(id));
      return done();
    }

    if (action === "duplicate") {
      const title = `${jamming.title} (Copy)`.slice(0, 200);
      const [contacts, questions] = await Promise.all([contactsOf(id), activeQuestions(id)]);
      const copy = await db.transaction(async (tx) => {
        const [row] = await tx
          .insert(jammings)
          .values({
            title,
            slug: makeSlug(jamming.title),
            description: jamming.description,
            venue: jamming.venue,
            venueMapUrl: jamming.venueMapUrl,
            nameLabel: jamming.nameLabel,
            nameNote: jamming.nameNote,
            phoneLabel: jamming.phoneLabel,
            phoneNote: jamming.phoneNote,
            eventStartsAt: jamming.eventStartsAt,
            eventEndsAt: jamming.eventEndsAt,
            registrationOpensAt: jamming.registrationOpensAt,
            registrationClosesAt: jamming.registrationClosesAt,
            slots: jamming.slots,
            pricePaise: jamming.pricePaise,
            sendWhatsapp: jamming.sendWhatsapp,
            showSocials: jamming.showSocials,
            createdBy: userId,
            updatedBy: userId,
          })
          .returning();
        if (contacts.length) {
          await tx.insert(jammingContacts).values(contacts.map((c, i) => ({ ...c, jammingId: row.id, sortOrder: i })));
        }
        if (questions.length) {
          await tx
            .insert(jammingQuestions)
            .values(questions.map((q) => ({ ...q, id: undefined, jammingId: row.id })));
        }
        return row;
      });
      return done({ id: copy.id });
    }

    if (jamming.status === "CANCELLED") return fail("This jamming is already cancelled");

    const setStatus = async (status: "ACTIVE" | "PAUSED") => {
      await db.transaction(async (tx) => {
        await tx
          .update(jammings)
          .set({ status, updatedBy: userId, updatedAt: new Date() })
          .where(eq(jammings.id, id));
        // Publishing before or after the registration dates lands on the right status
        await syncStatus(tx, id);
      });
      return done();
    };
    if (action === "publish" || action === "resume") return setStatus("ACTIVE");
    if (action === "pause") return setStatus("PAUSED");

    if (action === "cancel") {
      await db.transaction(async (tx) => {
        await tx.select({ id: jammings.id }).from(jammings).where(eq(jammings.id, id)).for("update");
        await tx
          .update(jammings)
          .set({ status: "CANCELLED", cancelledAt: new Date(), updatedBy: userId, updatedAt: new Date() })
          .where(eq(jammings.id, id));
        // Refunds are paid by hand: this only records what is owed
        await tx
          .update(jammingPayments)
          .set({ refundStatus: "PENDING" })
          .where(
            and(
              eq(jammingPayments.jammingId, id),
              eq(jammingPayments.status, "PAID"),
              eq(jammingPayments.refundStatus, "NONE"),
            ),
          );
        // Unsent confirmations would now be wrong
        await tx
          .delete(jammingMessages)
          .where(and(eq(jammingMessages.jammingId, id), eq(jammingMessages.status, "PENDING")));

        if (notify === true) {
          const contacts = await contactsOf(id, tx);
          const people = await tx
            .select()
            .from(jammingRegistrations)
            .where(and(eq(jammingRegistrations.jammingId, id), eq(jammingRegistrations.status, "PARTICIPANT")));
          await queueMessages(
            id,
            people.map((p) => ({ registrationId: p.id, phone: p.phone, body: cancellationText(jamming, contacts, p) })),
            tx,
          );
        }
      });
      if (notify === true) after(() => dispatchMessages(id));
      return done();
    }

    return fail("Unknown action");
  });
}
