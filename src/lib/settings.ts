import { inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { settings } from "@/db/schema";

export const SETTING_KEYS = {
  paymentUpiId: "payment_upi_id",
  paymentPayeeName: "payment_payee_name",
} as const;

export type PaymentSettings = { upiId: string; payeeName: string };

export async function getSettings(keys: string[]) {
  const rows = await db.select().from(settings).where(inArray(settings.key, keys));
  return Object.fromEntries(rows.map((r) => [r.key, r.value])) as Record<string, string>;
}

export async function getPaymentSettings(): Promise<PaymentSettings> {
  const map = await getSettings([SETTING_KEYS.paymentUpiId, SETTING_KEYS.paymentPayeeName]);
  return {
    upiId: map[SETTING_KEYS.paymentUpiId] ?? "",
    payeeName: map[SETTING_KEYS.paymentPayeeName] ?? "",
  };
}

export async function upsertSetting(key: string, value: string, userId: string | null) {
  await db
    .insert(settings)
    .values({ key, value, updatedBy: userId })
    .onConflictDoUpdate({
      target: settings.key,
      set: { value, updatedBy: userId, updatedAt: new Date() },
    });
}

export { UPI_ID_REGEX } from "@/lib/settings-shared";
