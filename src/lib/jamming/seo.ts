import { plainText } from "./sanitize";
import { formatClock, formatDay, formatPrice, jammingPath, type PublicJamming } from "./shared";

export const siteUrl = (path: string) => new URL(path, "https://www.sharathkancherla.com").toString();

/** "Monday, 11 January 2027, 6:00 pm IST · Venue · ₹199. Then the start of the description." */
export function metaDescription(j: PublicJamming) {
  const facts = [`${formatDay(j.eventStartsAt)}, ${formatClock(j.eventStartsAt)} IST`, j.venue, formatPrice(j.pricePaise)]
    .filter(Boolean)
    .join(" · ");
  const about = plainText(j.description);
  const text = `${facts}. ${about || "Join Sharath Kancherla for an evening of bhajans. Register online."}`;
  return text.length > 200 ? `${text.slice(0, 197).trimEnd()}…` : text;
}

/** schema.org Event, so search engines can show the date and place. */
export function eventJsonLd(j: PublicJamming, image: string) {
  const person = { "@type": "Person", name: "Sharath Chandra Kancherla", url: siteUrl("/") };
  const url = siteUrl(jammingPath(j.slug));
  return {
    "@context": "https://schema.org",
    "@type": "Event",
    name: j.title,
    description: metaDescription(j),
    startDate: j.eventStartsAt,
    endDate: j.eventEndsAt ?? undefined,
    eventStatus: `https://schema.org/${j.status === "CANCELLED" ? "EventCancelled" : "EventScheduled"}`,
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    location: j.venue ? { "@type": "Place", name: j.venue, address: j.venue, hasMap: j.venueMapUrl ?? undefined } : undefined,
    image: [image.startsWith("http") ? image : siteUrl(image)],
    organizer: person,
    performer: person,
    offers: {
      "@type": "Offer",
      url,
      price: j.pricePaise / 100,
      priceCurrency: "INR",
      availability: `https://schema.org/${j.status === "ACTIVE" ? "InStock" : j.status === "SCHEDULED" ? "PreOrder" : "SoldOut"}`,
      validFrom: j.registrationOpensAt,
    },
  };
}
