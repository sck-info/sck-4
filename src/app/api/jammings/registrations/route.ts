import { NextResponse } from "next/server";
import { and, count, desc, eq, exists, ilike, inArray, ne, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { jammingPayments, jammingQuestions, jammingRegistrations, jammings } from "@/db/schema";
import { createPaginationMeta, parsePaginationParams } from "@/lib/pagination";
import { adminOnly, isUuid } from "@/lib/jamming/http";
import { expireStaleAttempts } from "@/lib/jamming/server";

const EXPORT_LIMIT = 10000;

export async function GET(req: Request) {
  return adminOnly(async () => {
    const { searchParams } = new URL(req.url);
    const isExport = searchParams.get("all") === "true";
    const { page, limit, offset } = parsePaginationParams(searchParams);
    const type = searchParams.get("type") === "lead" ? "lead" : "participant";
    const jammingId = searchParams.get("jammingId") ?? "";
    const search = searchParams.get("search")?.trim();
    const refund = searchParams.get("refund");

    await expireStaleAttempts();

    const hasPayment = (condition: ReturnType<typeof eq>) =>
      exists(
        db
          .select({ id: jammingPayments.id })
          .from(jammingPayments)
          .where(and(eq(jammingPayments.registrationId, jammingRegistrations.id), condition)),
      );

    const where = and(
      type === "lead"
        ? eq(jammingRegistrations.status, "LEAD")
        : // anyone who paid belongs here, including those still owed a refund
          or(ne(jammingRegistrations.status, "LEAD"), hasPayment(ne(jammingPayments.refundStatus, "NONE"))),
      refund === "PENDING" || refund === "REFUNDED"
        ? hasPayment(eq(jammingPayments.refundStatus, refund))
        : undefined,
      isUuid(jammingId) ? eq(jammingRegistrations.jammingId, jammingId) : undefined,
      search
        ? or(
            ilike(jammingRegistrations.name, `%${search}%`),
            ilike(jammingRegistrations.email, `%${search}%`),
            ilike(jammingRegistrations.phone, `%${search.replace(/^\+/, "")}%`),
            ilike(jammingRegistrations.reference, `%${search}%`),
          )
        : undefined,
    );

    const [rows, [totals], options] = await Promise.all([
      db
        .select({ registration: jammingRegistrations, jammingTitle: jammings.title })
        .from(jammingRegistrations)
        .innerJoin(jammings, eq(jammings.id, jammingRegistrations.jammingId))
        .where(where)
        .orderBy(desc(jammingRegistrations.updatedAt))
        .limit(isExport ? EXPORT_LIMIT : limit)
        .offset(isExport ? 0 : offset),
      db.select({ total: count() }).from(jammingRegistrations).where(where),
      db.select({ id: jammings.id, title: jammings.title }).from(jammings).orderBy(desc(jammings.eventStartsAt)),
    ]);

    const ids = rows.map((r) => r.registration.id);
    const attempts = ids.length
      ? await db
          .select()
          .from(jammingPayments)
          .where(inArray(jammingPayments.registrationId, ids))
          .orderBy(jammingPayments.startedAt)
      : [];

    // Every question ever asked, so a changed form hides no one's answers. A removed
    // question is listed only if somebody actually answered it.
    const jammingIds = [...new Set(rows.map((r) => r.registration.jammingId))];
    const questions = jammingIds.length
      ? await db
          .select({
            id: jammingQuestions.id,
            jammingId: jammingQuestions.jammingId,
            prompt: jammingQuestions.prompt,
            removed: jammingQuestions.isDeleted,
          })
          .from(jammingQuestions)
          .where(
            and(
              inArray(jammingQuestions.jammingId, jammingIds),
              or(
                eq(jammingQuestions.isDeleted, false),
                exists(
                  db
                    .select({ id: jammingRegistrations.id })
                    .from(jammingRegistrations)
                    .where(
                      and(
                        eq(jammingRegistrations.jammingId, jammingQuestions.jammingId),
                        sql`${jammingRegistrations.answers} @> jsonb_build_array(jsonb_build_object('questionId', ${jammingQuestions.id}))`,
                      ),
                    ),
                ),
              ),
            ),
          )
          .orderBy(jammingQuestions.isDeleted, jammingQuestions.sortOrder)
      : [];

    return NextResponse.json({
      success: true,
      questions,
      data: rows.map((r) => ({
        ...r.registration,
        jammingTitle: r.jammingTitle,
        attempts: attempts.filter((a) => a.registrationId === r.registration.id),
      })),
      jammings: options,
      pagination: createPaginationMeta({ page, limit, total: totals.total }),
    });
  });
}
