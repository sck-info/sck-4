import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { jammings } from "@/db/schema";
import { db } from "@/lib/db";
import { sheetEmail, SheetError } from "@/lib/jamming/google-sheets";
import { adminOnly, fail, isUuid, readJson } from "@/lib/jamming/http";
import { syncSheet } from "@/lib/jamming/sheet-sync";

export const maxDuration = 60;

type Context = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Context) {
  return adminOnly(async () => {
    const { id } = await params;
    if (!isUuid(id)) return fail("Jamming not found", 404);
    const [row] = await db
      .select({ sheetUrl: jammings.sheetUrl, syncedAt: jammings.sheetSyncedAt })
      .from(jammings)
      .where(eq(jammings.id, id))
      .limit(1);
    if (!row) return fail("Jamming not found", 404);
    return NextResponse.json({ success: true, ...row, email: sheetEmail() });
  });
}

export async function POST(req: Request, { params }: Context) {
  return adminOnly(async () => {
    const { id } = await params;
    if (!isUuid(id)) return fail("Jamming not found", 404);
    const body = await readJson(req, 5_000);
    try {
      const result = await syncSheet(id, String(body.sheetUrl ?? "").trim().slice(0, 500), {
        participants: body.participants === true,
        leads: body.leads === true,
      });
      return NextResponse.json({ success: true, result });
    } catch (err) {
      if (err instanceof SheetError) return fail(err.message, err.status);
      throw err;
    }
  });
}
