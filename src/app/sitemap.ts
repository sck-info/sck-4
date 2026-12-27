import type { MetadataRoute } from "next";
import { notInArray } from "drizzle-orm";
import { jammings } from "@/db/schema";
import { db } from "@/lib/db";
import { siteUrl } from "@/lib/jamming/seo";
import { jammingPath } from "@/lib/jamming/shared";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const published = await db
    .select({ slug: jammings.slug, updatedAt: jammings.updatedAt })
    .from(jammings)
    .where(notInArray(jammings.status, ["DRAFT", "CANCELLED"]));

  return [
    { url: siteUrl("/"), changeFrequency: "weekly", priority: 1 },
    ...published.map((j) => ({
      url: siteUrl(jammingPath(j.slug)),
      lastModified: j.updatedAt,
      changeFrequency: "daily" as const,
      priority: 0.8,
    })),
  ];
}
