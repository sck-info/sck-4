import { cache } from "react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { auth } from "@/lib/auth";
import { getSlides, getSocials } from "@/lib/jamming/page-data";
import { getPublicJamming } from "@/lib/jamming/server";
import { eventJsonLd, metaDescription, siteUrl } from "@/lib/jamming/seo";
import { jammingPath } from "@/lib/jamming/shared";
import { JammingClient } from "./JammingClient";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

const load = cache(async (slug: string) => {
  const session = await auth();
  return getPublicJamming(slug, session?.user?.role === "ADMIN");
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const jamming = await load((await params).slug);
  if (!jamming) return { title: "Bhajan Jamming", robots: { index: false } };

  const title = `${jamming.title} | Bhajan Jamming`;
  const description = metaDescription(jamming);
  const url = siteUrl(jammingPath(jamming.slug));
  // Share previews must load the image from the site actually being shared
  const host = (await headers()).get("host");
  const hidden = jamming.isPreview || jamming.status === "CANCELLED";

  return {
    metadataBase: new URL(host ? `${host.startsWith("localhost") ? "http" : "https"}://${host}` : siteUrl("/")),
    title,
    description,
    keywords: ["Bhajan Jamming", "Bhajans", "Sharath Kancherla", "Satsang", "Kirtan", jamming.title, jamming.venue ?? ""].filter(Boolean),
    alternates: { canonical: url },
    openGraph: { type: "website", url, siteName: "Sharath Chandra Kancherla", locale: "en_IN", title, description },
    twitter: { card: "summary_large_image", title, description },
    robots: hidden ? { index: false, follow: false } : { index: true, follow: true },
  };
}

export default async function JammingPublicPage({ params }: Props) {
  const jamming = await load((await params).slug);
  if (!jamming) notFound();
  const [slides, socials] = await Promise.all([getSlides(), getSocials()]);
  return (
    <>
      {!jamming.isPreview && (
        <script
          type="application/ld+json"
          // "<" is escaped so no text can close the script tag
          dangerouslySetInnerHTML={{ __html: JSON.stringify(eventJsonLd(jamming, slides[0])).replace(/</g, "\\u003c") }}
        />
      )}
      <JammingClient initial={jamming} slides={slides} socials={socials} />
    </>
  );
}
