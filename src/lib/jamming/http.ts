import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { JammingError } from "./server";

export const fail = (message: string, status = 400) => NextResponse.json({ success: false, message }, { status });

/** Runs a route handler and turns errors into safe JSON responses. */
export async function handle(work: () => Promise<Response>) {
  try {
    return await work();
  } catch (err) {
    if (err instanceof JammingError) return fail(err.message, err.status);
    console.error("[Jamming]", err);
    return fail("Something went wrong. Please try again.", 500);
  }
}

export async function adminOnly(work: (userId: string | null) => Promise<Response>) {
  return handle(async () => {
    const session = await auth();
    if (session?.user?.role !== "ADMIN") return fail("Unauthorized", 401);
    return work(session.user.id ?? null);
  });
}

export const isUuid = (value: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

/** Reads a JSON body without letting a huge or broken one through. */
export async function readJson(req: Request, maxBytes = 100_000): Promise<Record<string, unknown>> {
  const text = await req.text();
  if (text.length > maxBytes) throw new JammingError("Request is too large", 413);
  try {
    const data = JSON.parse(text);
    if (data && typeof data === "object") return data;
  } catch {
    // handled below
  }
  throw new JammingError("Invalid request");
}
