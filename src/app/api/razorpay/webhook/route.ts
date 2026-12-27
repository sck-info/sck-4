import { after, NextResponse } from "next/server";
import { and, eq, ne } from "drizzle-orm";
import { db } from "@/lib/db";
import { jammingPayments } from "@/db/schema";
import { fail, handle } from "@/lib/jamming/http";
import { dispatchMessages } from "@/lib/jamming/messages";
import { validWebhookSignature, type RazorpayPayment } from "@/lib/jamming/razorpay";
import { confirmPayment } from "@/lib/jamming/server";

// Razorpay calls this even when the person closed the tab. Repeated and
// out-of-order events are harmless: confirmPayment only acts once.
export async function POST(req: Request) {
  return handle(async () => {
    const raw = await req.text();
    if (!validWebhookSignature(raw, req.headers.get("x-razorpay-signature") ?? "")) {
      return fail("Invalid signature", 401);
    }

    const body = JSON.parse(raw) as {
      event?: string;
      payload?: { payment?: { entity?: RazorpayPayment & { error_description?: string } } };
    };
    const payment = body.payload?.payment?.entity;
    if (!payment?.order_id) return NextResponse.json({ success: true });

    if (body.event === "payment.captured" || body.event === "order.paid") {
      const result = await confirmPayment(payment);
      if (result) after(() => dispatchMessages(result.jammingId));
    } else if (body.event === "payment.failed") {
      await db
        .update(jammingPayments)
        .set({ failureReason: (payment.error_description ?? "Payment failed").slice(0, 300) })
        .where(and(eq(jammingPayments.razorpayOrderId, payment.order_id), ne(jammingPayments.status, "PAID")));
    }

    return NextResponse.json({ success: true });
  });
}
