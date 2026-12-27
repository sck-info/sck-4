import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { fail, handle } from "@/lib/jamming/http";
import { getPublicJamming } from "@/lib/jamming/server";

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  return handle(async () => {
    const { slug } = await params;
    const session = await auth();
    const jamming = await getPublicJamming(slug, session?.user?.role === "ADMIN");
    if (!jamming) return fail("Not found", 404);
    return NextResponse.json({ success: true, jamming }, { headers: { "Cache-Control": "no-store" } });
  });
}
