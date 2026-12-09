import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { offeringSubCategories } from "@/db/schema";
import { auth } from "@/lib/auth";
import { asc, sql, eq, and, or, ilike } from "drizzle-orm";
import { parsePaginationParams, createPaginationMeta } from "@/lib/pagination";

export async function GET(req: Request) {
  try {
    const session = await auth();
    if (!session?.user || session.user.role !== "ADMIN") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const { page, limit, offset } = parsePaginationParams(searchParams);
    const categoryId = searchParams.get("categoryId");
    const searchQuery = searchParams.get("search");
    const statusQuery = searchParams.get("status");

    const conditions = [];
    if (categoryId) {
      conditions.push(eq(offeringSubCategories.categoryId, categoryId));
    }
    if (searchQuery) {
      const pattern = `%${searchQuery}%`;
      conditions.push(
        or(
          ilike(offeringSubCategories.name, pattern),
          ilike(offeringSubCategories.description, pattern)
        ) as any
      );
    }
    if (statusQuery === "active") {
      conditions.push(eq(offeringSubCategories.isActive, true));
    } else if (statusQuery === "inactive") {
      conditions.push(eq(offeringSubCategories.isActive, false));
    }

    const condition = conditions.length > 0 ? and(...conditions) : undefined;

    const countResult = await db
      .select({ count: sql<number>`count(*)` })
      .from(offeringSubCategories)
      .where(condition);

    const total = Number(countResult[0]?.count || 0);

    const data = await db
      .select()
      .from(offeringSubCategories)
      .where(condition)
      .orderBy(asc(offeringSubCategories.sortOrder))
      .limit(limit)
      .offset(offset);

    return NextResponse.json({
      data,
      pagination: createPaginationMeta({ page, limit, total }),
    });
  } catch (err) {
    console.error("GET sub-categories error:", err);
    return NextResponse.json({ error: "Failed to fetch sub-categories" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const session = await auth();
    if (!session?.user || session.user.role !== "ADMIN") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const {
      categoryId,
      price,
      name,
      description,
      topTags,
      tags,
      requiresBooking,
      sortOrder,
      isActive,
    } = body;

    if (!categoryId || !name) {
      return NextResponse.json({ error: "Category ID and Name are required" }, { status: 400 });
    }

    const parsedPrice = price === undefined || price === null || price === "" ? null : Number(price);
    if (parsedPrice !== null && (!Number.isInteger(parsedPrice) || parsedPrice < 0)) {
      return NextResponse.json({ error: "Price must be a whole number of rupees (0 or more)" }, { status: 400 });
    }

    const [newSubCategory] = await db
      .insert(offeringSubCategories)
      .values({
        categoryId,
        price: parsedPrice && parsedPrice > 0 ? parsedPrice : null,
        name,
        description,
        topTags: topTags || null,
        tags: tags || null,
        requiresBooking: requiresBooking ?? true,
        sortOrder: sortOrder ?? 0,
        isActive: isActive ?? true,
      })
      .returning();

    return NextResponse.json({ success: true, data: newSubCategory });
  } catch (err) {
    console.error("POST sub-categories error:", err);
    return NextResponse.json({ error: "Failed to create sub-category" }, { status: 500 });
  }
}
