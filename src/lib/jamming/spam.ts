import { lt, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { jammingRateLimits } from "@/db/schema";

const WINDOW_MS = 10 * 60 * 1000;

/** Counts a request and says whether it is still within the limit for this 10 minute window. */
export async function withinLimit(key: string, limit: number) {
  const windowStart = new Date(Math.floor(Date.now() / WINDOW_MS) * WINDOW_MS);
  const [row] = await db
    .insert(jammingRateLimits)
    .values({ key: key.slice(0, 120), windowStart })
    .onConflictDoUpdate({
      target: [jammingRateLimits.key, jammingRateLimits.windowStart],
      set: { hits: sql`${jammingRateLimits.hits} + 1` },
    })
    .returning({ hits: jammingRateLimits.hits });

  // Occasional clean-up, so the table stays small without a cron job
  if (Math.random() < 0.02) {
    await db.delete(jammingRateLimits).where(lt(jammingRateLimits.windowStart, new Date(Date.now() - WINDOW_MS * 6)));
  }
  return row.hits <= limit;
}

export function clientIp(req: Request) {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "unknown";
}
