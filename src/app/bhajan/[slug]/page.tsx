import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { asc, desc, eq } from "drizzle-orm";
import { aboutSlides, contacts } from "@/db/schema";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { plainText } from "@/lib/jamming/sanitize";
import { getPublicJamming } from "@/lib/jamming/server";
import { formatDateTime } from "@/lib/jamming/shared";
import { getSettings } from "@/lib/settings";
import { JammingClient, type Socials } from "./JammingClient";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

const load = cache(async (slug: string) => {
  const session = await auth();
  return getPublicJamming(slug, session?.user?.role === "ADMIN");
});

const getSlides = cache(async () => {
  const rows = await db
    .select({ url: aboutSlides.imageUrl })
    .from(aboutSlides)
    .where(eq(aboutSlides.isActive, true))
    .orderBy(asc(aboutSlides.sortOrder));
  return rows.map((r) => r.url);
});

/** Links of the active contact record, unless switched off in Settings. */
async function getSocials(): Promise<Socials | null> {
  const setting = await getSettings(["jamming_show_socials"]);
  if (setting.jamming_show_socials === "false") return null;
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

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const jamming = await load((await params).slug);
  if (!jamming) return { title: "Bhajan Jamming" };
  const description =
    plainText(jamming.description).slice(0, 160) ||
    `${formatDateTime(jamming.eventStartsAt)} IST${jamming.venue ? `, ${jamming.venue}` : ""}`;
  const image = (await getSlides())[0] ?? "/images/profile-hero.jpg";
  return {
    title: jamming.title,
    description,
    openGraph: { title: jamming.title, description, images: [image] },
    twitter: { card: "summary_large_image", title: jamming.title, description, images: [image] },
    alternates: { canonical: `/bhajan/${jamming.slug}` },
  };
}

export default async function JammingPublicPage({ params }: Props) {
  const jamming = await load((await params).slug);
  if (!jamming) notFound();
  const [slides, socials] = await Promise.all([getSlides(), getSocials()]);
  return <JammingClient initial={jamming} slides={slides.length ? slides : ["/images/sck-music.jpeg"]} socials={socials} />;
}
