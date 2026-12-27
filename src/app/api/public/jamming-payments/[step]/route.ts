import { after, NextResponse } from "next/server";
import { rememberRegistration } from "@/lib/jamming/done-cookie";
import { fail, handle, readJson } from "@/lib/jamming/http";
import { dispatchMessages } from "@/lib/jamming/messages";
import { ensureCaptured, fetchPayment, validCheckoutSignature } from "@/lib/jamming/razorpay";
import { confirmPayment, endAttempt, startPayment } from "@/lib/jamming/server";
import { clientIp, withinLimit } from "@/lib/jamming/spam";
import { readRegistrationToken } from "@/lib/jamming/tokens";

const text = (value: unknown) => (typeof value === "string" ? value.slice(0, 300) : "");

/** start, verify and attempt: the three calls the checkout makes. */
export async function POST(req: Request, { params }: { params: Promise<{ step: string }> }) {
  return handle(async () => {
    const { step } = await params;
    const body = await readJson(req, 5_000);
    const registrationId = readRegistrationToken(text(body.token));
    if (!registrationId) return fail("Please fill the form again.", 401);

    if (step === "start") {
      const allowed =
        (await withinLimit(`pay:ip:${clientIp(req)}`, 40)) && (await withinLimit(`pay:reg:${registrationId}`, 10));
      if (!allowed) return fail("Too many payment tries. Please wait a few minutes.", 429);
      return NextResponse.json({ success: true, ...(await startPayment(registrationId)) });
    }

    const orderId = text(body.orderId);
    if (!orderId) return fail("Invalid request");

    if (step === "attempt") {
      await endAttempt(registrationId, orderId, body.event === "failed" ? "failed" : "dismissed", text(body.reason));
      return NextResponse.json({ success: true });
    }

    if (step === "verify") {
      const paymentId = text(body.paymentId);
      if (!validCheckoutSignature(orderId, paymentId, text(body.signature))) {
        return fail("We could not verify this payment. If money was taken, please contact the organiser.");
      }
      const payment = await ensureCaptured(await fetchPayment(paymentId));
      const result = payment.order_id === orderId ? await confirmPayment(payment) : null;
      if (!result) {
        return fail("Your payment is still being processed. You will hear from us once it is confirmed.", 409);
      }
      after(() => dispatchMessages(result.jammingId));
      const res = NextResponse.json({ success: true, outcome: result.outcome, reference: result.reference });
      return rememberRegistration(res, result.slug, result.registrationId);
    }

    return fail("Not found", 404);
  });
}
