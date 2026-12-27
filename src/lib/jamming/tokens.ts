import { createHmac, timingSafeEqual } from "crypto";

// Signed values for the public flow. The secret never leaves the server.

function secret() {
  const value = process.env.NEXTAUTH_SECRET || process.env.AUTH_SECRET;
  if (!value) throw new Error("NEXTAUTH_SECRET is not configured");
  return value;
}

export function safeEqual(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

const sign = (purpose: string, value: string) =>
  createHmac("sha256", secret()).update(`jamming:${purpose}:${value}`).digest("base64url");

/** Issued with the page; tells how long ago the form was opened. */
export function makeFormToken(now = Date.now()) {
  return `${now}.${sign("form", String(now))}`;
}

const MIN_FILL_MS = 3000;
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

export function checkFormToken(token: string): "ok" | "too-fast" | "invalid" {
  const [issued, signature] = token.split(".");
  if (!issued || !signature || !safeEqual(signature, sign("form", issued))) return "invalid";
  const age = Date.now() - Number(issued);
  if (age > MAX_AGE_MS) return "invalid";
  return age < MIN_FILL_MS ? "too-fast" : "ok";
}

/**
 * Lets the person who just filled step 1 pay for that registration. Row ids are
 * visible through realtime, so an id alone must never be enough.
 */
export function makeRegistrationToken(registrationId: string) {
  return `${registrationId}.${sign("registration", registrationId)}`;
}

export function readRegistrationToken(token: string): string | null {
  const [id, signature] = token.split(".");
  if (!id || !signature || !safeEqual(signature, sign("registration", id))) return null;
  return id;
}
