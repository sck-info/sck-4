import { NextResponse } from "next/server";
import { enforceCronSecurity } from "@/lib/cron-guard";
import { syncAllStatuses } from "@/lib/jamming/server";

/** Daily at 12:00 AM IST, called by the server's crontab. No force bypass. */
async function handleCron(req: Request) {
  const auth = enforceCronSecurity(req);
  if (!auth.allowed) {
    return auth.response || NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const result = await syncAllStatuses();
    console.log(`[Cron: Jammings] checked ${result.checked}, changed ${result.changed}`);
    return NextResponse.json({ success: true, ...result });
  } catch (err) {
    console.error("Jammings cron error:", err);
    return NextResponse.json({ error: "Failed to update jamming statuses." }, { status: 500 });
  }
}

export const GET = handleCron;
export const POST = handleCron;
