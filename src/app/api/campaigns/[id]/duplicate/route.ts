import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { duplicateCampaign } from "@/lib/campaigns";

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await auth();
    if (session?.user?.role !== "ADMIN") {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 401 },
      );
    }

    const { id } = await params;
    const userId = session.user.id ? session.user.id : null;
    const duplicated = await duplicateCampaign(id, userId);

    if (!duplicated) {
      return NextResponse.json(
        { success: false, message: "Campaign not found" },
        { status: 404 },
      );
    }

    return NextResponse.json({
      success: true,
      id: duplicated.id,
      code: duplicated.code,
      title: duplicated.title,
    });
  } catch (err: unknown) {
    console.error(err);
    const message = err instanceof Error ? err.message : "Server Error";
    return NextResponse.json(
      { success: false, message },
      { status: 500 },
    );
  }
}
