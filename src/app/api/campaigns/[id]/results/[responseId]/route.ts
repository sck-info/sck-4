import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { campaignResponses } from "@/db/schema";
import { auth } from "@/lib/auth";
import { and, eq } from "drizzle-orm";

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string; responseId: string }> },
) {
  try {
    const session = await auth();
    if (session?.user?.role !== "ADMIN") {
      return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
    }

    const { id, responseId } = await params;
    // Answers are removed by the ON DELETE CASCADE on campaign_answers.response_id.
    const [deleted] = await db
      .delete(campaignResponses)
      .where(and(eq(campaignResponses.id, responseId), eq(campaignResponses.campaignId, id)))
      .returning({ id: campaignResponses.id });

    if (!deleted) {
      return NextResponse.json({ success: false, message: "Response not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true, message: "Response deleted" });
  } catch (err: any) {
    console.error(err);
    return NextResponse.json({ success: false, message: err.message || "Server Error" }, { status: 500 });
  }
}
