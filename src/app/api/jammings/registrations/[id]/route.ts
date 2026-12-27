import { after, NextResponse } from "next/server";
import { and, desc, eq, isNotNull, ne } from "drizzle-orm";
import { db } from "@/lib/db";
import { jammingPayments, jammingRegistrations } from "@/db/schema";
import { adminOnly, fail, isUuid, readJson } from "@/lib/jamming/http";
import { dispatchMessages } from "@/lib/jamming/messages";
import { razorpayKeys } from "@/lib/jamming/razorpay";
import { reconcileOrder, syncStatus } from "@/lib/jamming/server";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Context) {
  return adminOnly(async () => {
    const { id } = await params;
    if (!isUuid(id)) return fail("Not found", 404);
    const { action, paymentId, reference } = await readJson(req);
    const [registration] = await db
      .select()
      .from(jammingRegistrations)
      .where(eq(jammingRegistrations.id, id))
      .limit(1);
    if (!registration) return fail("Not found", 404);

    if (action === "cancel") {
      if (registration.status !== "PARTICIPANT") return fail("Only a confirmed participant can be cancelled");
      await db.transaction(async (tx) => {
        await tx
          .update(jammingRegistrations)
          .set({ status: "CANCELLED", cancelledAt: new Date(), updatedAt: new Date() })
          .where(eq(jammingRegistrations.id, id));
        await tx
          .update(jammingPayments)
          .set({ refundStatus: "PENDING" })
          .where(
            and(
              eq(jammingPayments.registrationId, id),
              eq(jammingPayments.status, "PAID"),
              eq(jammingPayments.refundStatus, "NONE"),
            ),
          );
        await syncStatus(tx, registration.jammingId); // a freed seat reopens a FULL one
      });
      return NextResponse.json({ success: true });
    }

    if (action === "refunded") {
      if (typeof paymentId !== "string" || !isUuid(paymentId)) return fail("Choose the payment");
      const [updated] = await db
        .update(jammingPayments)
        .set({
          refundStatus: "REFUNDED",
          refundReference: typeof reference === "string" ? reference.trim().slice(0, 100) || null : null,
          refundedAt: new Date(),
        })
        .where(
          and(
            eq(jammingPayments.id, paymentId),
            eq(jammingPayments.registrationId, id),
            eq(jammingPayments.refundStatus, "PENDING"),
          ),
        )
        .returning({ id: jammingPayments.id });
      if (!updated) return fail("This payment has no pending refund");
      return NextResponse.json({ success: true });
    }

    if (action === "check") {
      if (!razorpayKeys()) return fail("Razorpay keys are not set up yet");
      const orders = await db
        .select({ orderId: jammingPayments.razorpayOrderId })
        .from(jammingPayments)
        .where(
          and(
            eq(jammingPayments.registrationId, id),
            ne(jammingPayments.status, "PAID"),
            isNotNull(jammingPayments.razorpayOrderId),
          ),
        )
        .orderBy(desc(jammingPayments.startedAt))
        .limit(5);

      for (const { orderId } of orders) {
        const result = await reconcileOrder(orderId!);
        if (result) {
          after(() => dispatchMessages(result.jammingId));
          return NextResponse.json({ success: true, found: true, outcome: result.outcome });
        }
      }
      return NextResponse.json({ success: true, found: false });
    }

    return fail("Unknown action");
  });
}
