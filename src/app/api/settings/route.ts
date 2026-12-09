import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import {
  SETTING_KEYS,
  UPI_ID_REGEX,
  getPaymentSettings,
  upsertSetting,
} from "@/lib/settings";

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user || session.user.role !== "ADMIN") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const payment = await getPaymentSettings();
    return NextResponse.json({ success: true, data: { payment } });
  } catch (err) {
    console.error("GET settings error:", err);
    return NextResponse.json({ error: "Failed to fetch settings" }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  try {
    const session = await auth();
    if (!session?.user || session.user.role !== "ADMIN") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const upiId = String(body?.upiId ?? "").trim();
    const payeeName = String(body?.payeeName ?? "").trim();

    if (!UPI_ID_REGEX.test(upiId)) {
      return NextResponse.json(
        { error: "Enter a valid UPI ID, like name@bank" },
        { status: 400 },
      );
    }
    if (!payeeName || payeeName.length > 100) {
      return NextResponse.json(
        { error: "Payee name is required (max 100 characters)" },
        { status: 400 },
      );
    }

    const userId = session.user.id ?? null;
    await upsertSetting(SETTING_KEYS.paymentUpiId, upiId, userId);
    await upsertSetting(SETTING_KEYS.paymentPayeeName, payeeName, userId);

    return NextResponse.json({ success: true, data: { payment: { upiId, payeeName } } });
  } catch (err) {
    console.error("PUT settings error:", err);
    return NextResponse.json({ error: "Failed to save settings" }, { status: 500 });
  }
}
