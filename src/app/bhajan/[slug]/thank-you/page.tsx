import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CalendarPlus, CheckCircle2, Info, UserPlus } from "lucide-react";
import { ShareButton } from "@/components/jamming/share-button";
import { JammingShell, SocialFooter } from "@/components/jamming/shell";
import { Button } from "@/components/ui/button";
import { DONE_COOKIE } from "@/lib/jamming/done-cookie";
import { getSlides, getSocials } from "@/lib/jamming/page-data";
import { getConfirmation } from "@/lib/jamming/server";
import {
  DEFAULT_NAME_LABEL,
  DEFAULT_PHONE_LABEL,
  calendarUrl,
  formatClock,
  formatDay,
  formatPrice,
  jammingPath,
} from "@/lib/jamming/shared";
import { readRegistrationToken } from "@/lib/jamming/tokens";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Thank you", robots: { index: false, follow: false } };

const pill = "h-12 w-full rounded-full text-sm font-semibold";

export default async function ThankYouPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const token = (await cookies()).get(DONE_COOKIE)?.value;
  const id = token ? readRegistrationToken(token) : null;
  const found = id ? await getConfirmation(slug, id) : null;
  if (!found) redirect(jammingPath(slug));

  const { person, jamming, payment, booked } = found;
  const when = `${formatDay(jamming.eventStartsAt)}, ${formatClock(jamming.eventStartsAt)} IST`;
  const rows: [string, React.ReactNode][] = [
    [jamming.nameLabel || DEFAULT_NAME_LABEL, person.name],
    [jamming.phoneLabel || DEFAULT_PHONE_LABEL, `+${person.phone}`],
    ...person.answers
      .filter((a) => a.value !== null && a.value !== "")
      .map((a): [string, string] => [a.prompt, Array.isArray(a.value) ? a.value.join(", ") : String(a.value)]),
    ["When", when],
    ...(jamming.venue
      ? ([[
          "Venue",
          <>
            {jamming.venue}
            {jamming.venueMapUrl && (
              <a href={jamming.venueMapUrl} target="_blank" rel="noopener noreferrer" className="ml-2 font-semibold text-[#b86a16] underline">
                Map
              </a>
            )}
          </>,
        ]] as [string, React.ReactNode][])
      : []),
    ["Amount", payment ? formatPrice(payment.amountPaise) : "Free"],
    ...(payment?.razorpayPaymentId ? ([["Payment id", payment.razorpayPaymentId]] as [string, string][]) : []),
  ];

  return (
    <JammingShell slides={await getSlides()} footer={jamming.showSocials && <SocialFooter socials={await getSocials()} />}>
      <div className="mt-4 text-center">
        {booked ? <CheckCircle2 className="mx-auto size-14 text-[#3f7a4d]" /> : <Info className="mx-auto size-14 text-[#b86a16]" />}
        <h1 className="font-display mt-2 text-3xl font-bold text-[#1c1f4a]">
          {booked ? "Thank you, your slot is booked" : "We could not give you a seat"}
        </h1>
        <p className="mt-1 text-sm text-[#5a5e7a]">
          {booked ? `Hi ${person.name} 👋 See you at ${jamming.title}.` : "Your payment arrived after the seats were taken. It will be refunded."}
        </p>
      </div>

      <div className="mt-5 rounded-2xl border-2 border-dashed border-[#e8962e] bg-[#fdf0dc]/60 py-4 text-center">
        <p className="text-xs font-bold uppercase tracking-widest text-[#b86a16]">Booking reference</p>
        <p className="mt-1 select-all font-mono text-2xl font-bold tracking-wider text-[#1c1f4a]">{person.reference}</p>
      </div>

      <dl className="mt-5 divide-y divide-[#f1ece0] text-sm">
        {rows.map(([label, value], index) => (
          <div key={index} className="flex justify-between gap-4 py-2.5">
            <dt className="text-[#5a5e7a]">{label}</dt>
            <dd className="max-w-[65%] break-words text-right font-medium text-[#1c1f4a]">{value}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-6 space-y-3">
        {booked && (
          <>
            <ShareButton slug={slug} title={jamming.title} when={when} className={`${pill} bg-[#b86a16] text-white hover:bg-[#9a5610]`} />
            <Button asChild className={`${pill} bg-[#1c1f4a] text-white hover:bg-[#2a2e66]`}>
              <Link href={jammingPath(slug)}>
                <UserPlus /> Register a friend
              </Link>
            </Button>
            <Button asChild variant="outline" className={pill}>
              <a href={calendarUrl(jamming)} target="_blank" rel="noopener noreferrer">
                <CalendarPlus /> Add to calendar
              </a>
            </Button>
          </>
        )}
      </div>
    </JammingShell>
  );
}
