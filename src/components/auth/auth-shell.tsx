import Link from "next/link";
import { cn } from "@/lib/utils";

/**
 * One layout for every auth page (login, register, forgot/reset password).
 * Brand panel on the left from lg up; just the form on phones.
 */
export function AuthShell({
  title,
  description,
  children,
  footer,
  maxWidth = "max-w-sm",
}: {
  title: string;
  description?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  /** Tailwind max-width class for the form column (register is wider). */
  maxWidth?: string;
}) {
  return (
    <div className="grid min-h-svh bg-white lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="relative hidden overflow-hidden bg-[#1c1f4a] lg:block">
        <img
          src="/images/sck-lifeskills.jpeg"
          alt=""
          className="absolute inset-0 size-full object-cover opacity-40"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#1c1f4a] via-[#1c1f4a]/70 to-[#1c1f4a]/30" />
        <div className="relative flex h-full flex-col justify-between p-10 xl:p-14">
          <Link href="/" className="font-display text-xl font-bold text-white">
            Sharath Kancherla
          </Link>
          <div className="space-y-3">
            <p className="font-display text-3xl font-bold leading-tight text-white xl:text-4xl">
              Holistic wellness, healing and life skills.
            </p>
            <p className="max-w-md text-sm leading-relaxed text-white/70">
              Book sessions, follow your journey and stay connected, all from one place.
            </p>
          </div>
        </div>
      </aside>

      <main className="flex items-center justify-center px-5 py-10 sm:px-8">
        <div className={cn("w-full", maxWidth)}>
          <Link
            href="/"
            className="mb-8 inline-block font-display text-lg font-bold text-[#1c1f4a] lg:hidden"
          >
            Sharath Kancherla
          </Link>
          <div className="mb-6 space-y-1.5">
            <h1 className="font-display text-3xl font-bold tracking-tight text-[#1c1f4a]">{title}</h1>
            {description && <p className="text-sm text-[#5a5e7a]">{description}</p>}
          </div>
          {children}
          {footer && <div className="mt-6 text-center text-sm text-[#5a5e7a]">{footer}</div>}
        </div>
      </main>
    </div>
  );
}
