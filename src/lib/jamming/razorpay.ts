import { createHmac } from "crypto";
import { safeEqual } from "./tokens";

// Small client for the three Razorpay calls we need. No SDK required.

const API = "https://api.razorpay.com/v1";

export type RazorpayPayment = {
  id: string;
  order_id: string;
  amount: number;
  currency: string;
  status: "created" | "authorized" | "captured" | "refunded" | "failed";
  method?: string;
};

export function razorpayKeys() {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  return keyId && keySecret ? { keyId, keySecret } : null;
}

async function call<T>(path: string, body?: unknown): Promise<T> {
  const keys = razorpayKeys();
  if (!keys) throw new Error("Razorpay keys are not configured");
  const res = await fetch(`${API}${path}`, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: `Basic ${Buffer.from(`${keys.keyId}:${keys.keySecret}`).toString("base64")}`,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15000),
    cache: "no-store",
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Razorpay: ${json?.error?.description ?? `HTTP ${res.status}`}`);
  return json as T;
}

export function createOrder(amountPaise: number, receipt: string, notes: Record<string, string>) {
  return call<{ id: string }>("/orders", {
    amount: amountPaise,
    currency: "INR",
    receipt,
    notes,
    payment_capture: 1,
  });
}

export async function orderPayments(orderId: string) {
  const res = await call<{ items: RazorpayPayment[] }>(`/orders/${encodeURIComponent(orderId)}/payments`);
  return res.items;
}

export function fetchPayment(paymentId: string) {
  return call<RazorpayPayment>(`/payments/${encodeURIComponent(paymentId)}`);
}

/** Captures a payment that is only authorised, so the money is actually collected. */
export async function ensureCaptured(payment: RazorpayPayment): Promise<RazorpayPayment> {
  if (payment.status !== "authorized") return payment;
  return call<RazorpayPayment>(`/payments/${encodeURIComponent(payment.id)}/capture`, {
    amount: payment.amount,
    currency: payment.currency,
  });
}

const hmac = (secret: string, data: string) => createHmac("sha256", secret).update(data).digest("hex");

export function validCheckoutSignature(orderId: string, paymentId: string, signature: string) {
  const keys = razorpayKeys();
  return !!keys && safeEqual(signature, hmac(keys.keySecret, `${orderId}|${paymentId}`));
}

export function validWebhookSignature(rawBody: string, signature: string) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
  return !!secret && !!signature && safeEqual(signature, hmac(secret, rawBody));
}
