import { after, NextResponse } from "next/server";
import { and, count, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { jammingRegistrations, jammings } from "@/db/schema";
import { adminOnly, fail, isUuid, readJson } from "@/lib/jamming/http";
import { contactsOf, dispatchMessages, queueMessages, updateText } from "@/lib/jamming/messages";
import { razorpayKeys } from "@/lib/jamming/razorpay";
import { bookedCounts, getJammingBundle, jammingValues, saveStructure, syncStatus } from "@/lib/jamming/server";
import { firstError, jammingUpsertSchema } from "@/lib/jamming/validators";

type Context = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Context) {
  return adminOnly(async () => {
    const { id } = await params;
    const bundle = isUuid(id) ? await getJammingBundle(id) : null;
    if (!bundle) return fail("Jamming not found", 404);
    return NextResponse.json({ success: true, ...bundle, paymentsConfigured: !!razorpayKeys() });
  });
}

export async function PUT(req: Request, { params }: Context) {
  return adminOnly(async (userId) => {
    const { id } = await params;
    if (!isUuid(id)) return fail("Jamming not found", 404);
    const parsed = jammingUpsertSchema.safeParse(await readJson(req));
    if (!parsed.success) return fail(firstError(parsed.error));

    const outcome = await db.transaction(async (tx) => {
      const [current] = await tx.select().from(jammings).where(eq(jammings.id, id)).for("update");
      if (!current) return { error: "Jamming not found", status: 404 };
      if (current.status === "CANCELLED") return { error: "A cancelled jamming cannot be edited", status: 400 };

      const booked = (await bookedCounts([id], tx)).get(id) ?? 0;
      if (parsed.data.slots && parsed.data.slots < booked) {
        return { error: `${booked} people are already booked, so slots cannot be lower than that`, status: 400 };
      }

      const [saved] = await tx
        .update(jammings)
        .set({ ...jammingValues(parsed.data), updatedBy: userId, updatedAt: new Date() })
        .where(eq(jammings.id, id))
        .returning();
      await saveStructure(tx, id, parsed.data);
      await syncStatus(tx, id);

      if (parsed.data.notifyParticipants) {
        const contacts = await contactsOf(id, tx);
        const people = await tx
          .select()
          .from(jammingRegistrations)
          .where(and(eq(jammingRegistrations.jammingId, id), eq(jammingRegistrations.status, "PARTICIPANT")));
        await queueMessages(
          id,
          people.map((p) => ({ registrationId: p.id, phone: p.phone, body: updateText(saved, contacts, p) })),
          tx,
        );
      }
      return { error: null, status: 200 };
    });

    if (outcome.error) return fail(outcome.error, outcome.status);
    if (parsed.data.notifyParticipants) after(() => dispatchMessages(id));
    return NextResponse.json({ success: true, id });
  });
}

export async function DELETE(_req: Request, { params }: Context) {
  return adminOnly(async () => {
    const { id } = await params;
    if (!isUuid(id)) return fail("Jamming not found", 404);
    const [{ people }] = await db
      .select({ people: count() })
      .from(jammingRegistrations)
      .where(eq(jammingRegistrations.jammingId, id));
    if (people > 0) return fail("People have already filled this form. Cancel it instead, so the records are kept.");

    await db.delete(jammings).where(eq(jammings.id, id));
    return NextResponse.json({ success: true });
  });
}
