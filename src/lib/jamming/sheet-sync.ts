import { and, asc, eq, isNull, lt, or } from "drizzle-orm";
import { jammingPayments, jammingQuestions, jammingRegistrations, jammings } from "@/db/schema";
import { db } from "@/lib/db";
import { openSpreadsheet, sheetEmail, SheetError, spreadsheetId } from "./google-sheets";
import { syncTab, type Column, type SheetRecord, type TabResult } from "./sheet-tab";
import { DEFAULT_NAME_LABEL, DEFAULT_PHONE_LABEL, formatDateTime } from "./shared";

export type SyncResult = { participants?: TabResult; leads?: TabResult };

const CLAIM_MS = 2 * 60 * 1000;

async function load(jamming: typeof jammings.$inferSelect) {
  const [people, payments, questions] = await Promise.all([
    db.select().from(jammingRegistrations).where(eq(jammingRegistrations.jammingId, jamming.id)).orderBy(asc(jammingRegistrations.createdAt)),
    db.select().from(jammingPayments).where(eq(jammingPayments.jammingId, jamming.id)).orderBy(asc(jammingPayments.startedAt)),
    db.select().from(jammingQuestions).where(eq(jammingQuestions.jammingId, jamming.id)).orderBy(asc(jammingQuestions.isDeleted), asc(jammingQuestions.sortOrder)),
  ]);

  const asked = questions.filter((q) => !q.isDeleted || people.some((p) => p.answers.some((a) => a.questionId === q.id)));
  const columns: Column[] = [
    { key: "reference", header: "Reference" },
    { key: "name", header: jamming.nameLabel || DEFAULT_NAME_LABEL },
    { key: "phone", header: jamming.phoneLabel || DEFAULT_PHONE_LABEL },
    ...asked.map((q) => ({ key: `q:${q.id}`, header: q.prompt })),
    { key: "status", header: "Status" },
    { key: "registered", header: "Registered on" },
    { key: "paid", header: "Booked on" },
    { key: "amount", header: "Amount (₹)" },
    { key: "payment", header: "Payment id" },
    { key: "refund", header: "Refund" },
  ];

  const records = people.map((person) => {
    const own = payments.filter((p) => p.registrationId === person.id);
    const paid = own.find((p) => p.status === "PAID");
    const refund = own.find((p) => p.refundStatus !== "NONE")?.refundStatus;
    const status =
      person.status === "LEAD" ? "Lead" : person.status === "CANCELLED" ? "Cancelled" : person.amountPaise ? "Paid" : "Booked";
    const cells: Record<string, string | number> = {
      reference: person.reference,
      name: person.name,
      phone: `+${person.phone}`,
      status,
      registered: formatDateTime(person.createdAt.toISOString()),
      paid: person.confirmedAt ? formatDateTime(person.confirmedAt.toISOString()) : "",
      amount: paid ? paid.amountPaise / 100 : "",
      payment: paid?.razorpayPaymentId ?? "",
      refund: refund === "PENDING" ? "Refund pending" : refund === "REFUNDED" ? "Refunded" : "",
    };
    for (const answer of person.answers) {
      cells[`q:${answer.questionId}`] = Array.isArray(answer.value) ? answer.value.join(", ") : String(answer.value ?? "");
    }
    return { reference: person.reference, lead: person.status === "LEAD", owedRefund: !!refund, cells };
  });

  return { columns, records };
}

/** Saves the link, then brings the chosen tabs up to date. */
export async function syncSheet(jammingId: string, url: string, want: { participants: boolean; leads: boolean }): Promise<SyncResult> {
  const id = spreadsheetId(url);
  if (!id) throw new SheetError("Paste the full link of a Google Sheet (https://docs.google.com/spreadsheets/d/…).");

  const [jamming] = await db.update(jammings).set({ sheetUrl: url }).where(eq(jammings.id, jammingId)).returning();
  if (!jamming) throw new SheetError("Jamming not found", 404);
  if (!want.participants && !want.leads) return {};

  // One sync at a time, so the same row is never added twice
  const claimed = await db
    .update(jammings)
    .set({ sheetSyncStartedAt: new Date() })
    .where(and(eq(jammings.id, jammingId), or(isNull(jammings.sheetSyncStartedAt), lt(jammings.sheetSyncStartedAt, new Date(Date.now() - CLAIM_MS)))))
    .returning({ id: jammings.id });
  if (!claimed.length) throw new SheetError("A sync is already running. Try again in a minute.", 409);

  try {
    const call = await openSpreadsheet(id);
    const editor = sheetEmail()!;
    const { columns, records } = await load(jamming);
    const result: SyncResult = {};

    if (want.participants) {
      // Everyone who booked, and anyone who paid and is still owed money
      const rows: SheetRecord[] = records.map((r) => ({ reference: r.reference, cells: r.cells, add: !r.lead || r.owedRefund }));
      result.participants = await syncTab(call, "Participants", columns, rows.filter((r) => r.add), editor);
    }
    if (want.leads) {
      // Only open leads are added; those already listed follow their status
      const rows: SheetRecord[] = records.map((r) => ({ reference: r.reference, cells: r.cells, add: r.lead }));
      result.leads = await syncTab(call, "Leads", columns, rows, editor);
    }

    await db.update(jammings).set({ sheetSyncedAt: new Date() }).where(eq(jammings.id, jammingId));
    return result;
  } finally {
    await db.update(jammings).set({ sheetSyncStartedAt: null }).where(eq(jammings.id, jammingId));
  }
}
