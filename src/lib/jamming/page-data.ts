import { cache } from "react";
import { asc, desc, eq } from "drizzle-orm";
import { aboutSlides, contacts } from "@/db/schema";
import { db } from "@/lib/db";

export type Socials = { instagram?: string; youtube?: string; linkedin?: string };

export const getSlides = cache(async () => {
  const rows = await db
    .select({ url: aboutSlides.imageUrl })
    .from(aboutSlides)
    .where(eq(aboutSlides.isActive, true))
    .orderBy(asc(aboutSlides.sortOrder));
  return rows.length ? rows.map((r) => r.url) : ["/images/sck-music.jpeg"];
});

/** Links of the active contact record. Each jamming decides whether to show them. */
export async function getSocials(): Promise<Socials | null> {
  const [row] = await db
    .select()
    .from(contacts)
    .where(eq(contacts.isActive, true))
    .orderBy(desc(contacts.updatedAt))
    .limit(1);
  const web = (url: string | null) => (url && /^https?:\/\//i.test(url) ? url : undefined);
  return row
    ? { instagram: web(row.instagramLink), youtube: web(row.youtubeLink), linkedin: web(row.linkedinLink) }
    : null;
}
