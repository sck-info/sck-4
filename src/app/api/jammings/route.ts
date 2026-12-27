import { NextResponse } from "next/server";
import { and, count, desc, eq, ilike, inArray, sum } from "drizzle-orm";
import { db } from "@/lib/db";
import { jammingPayments, jammingRegistrations, jammingStatusEnum, jammings } from "@/db/schema";
import { createPaginationMeta, parsePaginationParams } from "@/lib/pagination";
import { adminOnly, fail, readJson } from "@/lib/jamming/http";
import { messageCounts } from "@/lib/jamming/messages";
import { razorpayKeys } from "@/lib/jamming/razorpay";
import { bookedCounts, jammingValues, makeSlug, saveStructure } from "@/lib/jamming/server";
import { computeStatus, type JammingStatus } from "@/lib/jamming/shared";
import { firstError, jammingUpsertSchema } from "@/lib/jamming/validators";

export async function GET(req: Request) {
  return adminOnly(async () => {
    const { searchParams } = new URL(req.url);
    const { page, limit, offset } = parsePaginationParams(searchParams);
    const search = searchParams.get("search")?.trim();
    const status = searchParams.get("status");

    const where = and(
      search ? ilike(jammings.title, `%${search}%`) : undefined,
      jammingStatusEnum.enumValues.includes(status as JammingStatus)
        ? eq(jammings.status, status as JammingStatus)
        : undefined,
    );
    const [list, [totals]] = await Promise.all([
      db.select().from(jammings).where(where).orderBy(desc(jammings.eventStartsAt)).limit(limit).offset(offset),
      db.select({ total: count() }).from(jammings).where(where),
    ]);

    const ids = list.map((j) => j.id);
    const [booked, messages, leads, money] = await Promise.all([
      bookedCounts(ids),
      messageCounts(ids),
      ids.length
        ? db
            .select({ jammingId: jammingRegistrations.jammingId, leads: count() })
            .from(jammingRegistrations)
            .where(and(inArray(jammingRegistrations.jammingId, ids), eq(jammingRegistrations.status, "LEAD")))
            .groupBy(jammingRegistrations.jammingId)
        : [],
      ids.length
        ? db
            .select({
              jammingId: jammingPayments.jammingId,
              refundStatus: jammingPayments.refundStatus,
              amount: sum(jammingPayments.amountPaise),
              payments: count(),
            })
            .from(jammingPayments)
            .where(and(inArray(jammingPayments.jammingId, ids), eq(jammingPayments.status, "PAID")))
            .groupBy(jammingPayments.jammingId, jammingPayments.refundStatus)
        : [],
    ]);

    const data = list.map((j) => {
      const paid = money.filter((m) => m.jammingId === j.id);
      return {
        id: j.id,
        slug: j.slug,
        title: j.title,
        venue: j.venue,
        status: j.status,
        eventStartsAt: j.eventStartsAt,
        pricePaise: j.pricePaise,
        slots: j.slots,
        booked: booked.get(j.id) ?? 0,
        displayStatus: computeStatus(j, booked.get(j.id) ?? 0),
        leads: leads.find((l) => l.jammingId === j.id)?.leads ?? 0,
        collectedPaise: paid.filter((m) => m.refundStatus === "NONE").reduce((t, m) => t + Number(m.amount), 0),
        refundsPending: paid.find((m) => m.refundStatus === "PENDING")?.payments ?? 0,
        messagesPending: messages.get(j.id)?.pending ?? 0,
        messagesFailed: messages.get(j.id)?.failed ?? 0,
      };
    });

    return NextResponse.json({
      success: true,
      data,
      pagination: createPaginationMeta({ page, limit, total: totals.total }),
      paymentsConfigured: !!razorpayKeys(),
    });
  });
}

export async function POST(req: Request) {
  return adminOnly(async (userId) => {
    const parsed = jammingUpsertSchema.safeParse(await readJson(req));
    if (!parsed.success) return fail(firstError(parsed.error));

    const created = await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(jammings)
        .values({
          ...jammingValues(parsed.data),
          slug: makeSlug(parsed.data.title),
          createdBy: userId,
          updatedBy: userId,
        })
        .returning();
      await saveStructure(tx, row.id, parsed.data);
      return row;
    });

    return NextResponse.json({ success: true, id: created.id, slug: created.slug });
  });
}
