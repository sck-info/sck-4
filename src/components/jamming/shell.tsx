import { FaInstagram, FaLinkedinIn, FaYoutube } from "react-icons/fa6";
import type { Socials } from "@/lib/jamming/page-data";
import { Avatar } from "./avatar";
import { InstrumentPattern } from "./instruments";

/** The screen full of small instruments behind the cards. */
export function JammingBackdrop({ children }: { children: React.ReactNode }) {
  return (
    <main className="relative min-h-screen bg-[linear-gradient(160deg,#fdf3e1_0%,#faf7f2_50%,#f6e9d2_100%)] px-3 pb-10 pt-16 sm:px-6 sm:pt-20">
      <div className="pointer-events-none fixed inset-0 opacity-[0.28]">
        <InstrumentPattern />
      </div>
      {children}
    </main>
  );
}

export const cardClass =
  "rounded-2xl border border-[#e8dcc4] bg-white shadow-[0_24px_60px_-28px_rgba(28,31,74,0.4)]";

/** A card with the small round photo on its top edge. */
export function PhotoCard({ slides, compact, className = "", children }: { slides: string[]; compact?: boolean; className?: string; children: React.ReactNode }) {
  return (
    <div className={`relative ${cardClass} ${className}`}>
      <div className="absolute left-1/2 top-0 -translate-x-1/2 -translate-y-1/2">
        <Avatar slides={slides} />
      </div>
      <div className={`px-4 sm:px-6 ${compact ? "pb-4 pt-12" : "pb-6 pt-14 sm:pb-8"}`}>
        <p className="text-center text-xs font-bold uppercase tracking-[0.25em] text-[#b86a16]">Sharath Kancherla</p>
        {children}
      </div>
    </div>
  );
}

/** One centred card, for pages with a single thing to say. */
export function JammingShell({ slides, wide, footer, children }: { slides: string[]; wide?: boolean; footer?: React.ReactNode; children: React.ReactNode }) {
  return (
    <JammingBackdrop>
      <PhotoCard slides={slides} compact={wide} className={`mx-auto w-full ${wide ? "max-w-5xl" : "max-w-xl"}`}>
        {children}
      </PhotoCard>
      {footer}
    </JammingBackdrop>
  );
}

/** The page footer. */
export function SocialFooter({ socials }: { socials: Socials | null }) {
  const links = [
    { href: socials?.instagram, label: "Instagram", Icon: FaInstagram },
    { href: socials?.youtube, label: "YouTube", Icon: FaYoutube },
    { href: socials?.linkedin, label: "LinkedIn", Icon: FaLinkedinIn },
  ].filter((link) => link.href);
  if (!links.length) return null;

  return (
    <footer className={`relative mx-auto mt-6 w-fit max-w-full px-5 py-4 text-center ${cardClass}`}>
      <p className="text-xs font-bold uppercase tracking-widest text-[#b86a16]">Follow Sharath Kancherla</p>
      <ul className="mt-3 flex flex-wrap justify-center gap-2">
        {links.map(({ href, label, Icon }) => (
          <li key={label}>
            <a href={href} target="_blank" rel="noopener noreferrer" className="flex h-10 items-center gap-2 rounded-full border border-[#e8dcc4] bg-white px-4 text-sm font-medium text-[#1c1f4a] shadow-sm transition hover:border-[#b86a16] hover:text-[#b86a16]">
              <Icon className="size-4 text-[#b86a16]" />
              {label}
            </a>
          </li>
        ))}
      </ul>
    </footer>
  );
}
