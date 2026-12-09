import { db } from "@/lib/db";
import { offeringSubCategories, subCategoryQuestions, formQuestions } from "@/db/schema";
import { eq, and, asc, or } from "drizzle-orm";
import BookingClient from "@/components/BookingClient";
import { getPaymentSettings } from "@/lib/settings";
import { notFound } from "next/navigation";

export const revalidate = 0;

export default async function BookOfferingPage({
  params,
}: {
  params: Promise<any>;
}) {
  const { id } = await params;

  // Since id is string, decode it from URL format
  const decodedId = decodeURIComponent(id);

  // We check if decodedId is a valid UUID
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(decodedId);

  // Fetch offering sub-category details by ID or Name
  const subCategoryList = await db
    .select()
    .from(offeringSubCategories)
    .where(
      or(
        isUuid ? eq(offeringSubCategories.id, decodedId) : undefined,
        eq(offeringSubCategories.name, decodedId)
      )
    )
    .limit(1);

  if (subCategoryList.length === 0) {
    notFound();
  }

  const subCategory = subCategoryList[0];

  const payment = await getPaymentSettings();

  // Fetch linked form questions in sort order
  const linkedQuestions = await db
    .select({
      id: formQuestions.id,
      fieldLabel: formQuestions.fieldLabel,
      fieldType: formQuestions.fieldType,
      options: formQuestions.options,
      allowOther: formQuestions.allowOther,
      isRequired: subCategoryQuestions.isRequired,
      sortOrder: subCategoryQuestions.sortOrder,
    })
    .from(subCategoryQuestions)
    .innerJoin(formQuestions, eq(subCategoryQuestions.questionId, formQuestions.id))
    .where(eq(subCategoryQuestions.subCategoryId, subCategory.id))
    .orderBy(asc(subCategoryQuestions.sortOrder));

  return (
    <main style={{ minHeight: "100vh", background: "var(--ivory)", paddingTop: "calc(var(--header-height) + 1.5rem)" }}>
      <BookingClient
        subCategory={subCategory}
        payment={payment}
        initialQuestions={linkedQuestions}
      />
    </main>
  );
}
