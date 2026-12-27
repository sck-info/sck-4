import Link from "next/link";

export const POLICIES = [
  { href: "/privacy-policy", label: "Privacy Policy" },
  { href: "/terms", label: "Terms & Conditions" },
  { href: "/refund-policy", label: "Refunds & Cancellation" },
];

export type PolicySection = { heading: string; body?: string[]; points?: string[] };

/** The shared layout of the policy pages. */
export function PolicyPage({ title, intro, updated, sections }: { title: string; intro: string; updated: string; sections: PolicySection[] }) {
  return (
    <main style={{ minHeight: "100vh", background: "var(--ivory)", paddingTop: "calc(var(--header-height) + 2rem)" }}>
      <article className="mx-auto max-w-3xl px-5 pb-16">
        <header className="mb-8 space-y-3">
          <h1 className="font-serif text-3xl leading-tight text-[#1c1f4a] sm:text-4xl">{title}</h1>
          <p className="text-sm leading-relaxed text-[#5a5e7a]">{intro}</p>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#b86a16]">Last updated: {updated}</p>
        </header>

        <div className="space-y-8 rounded-2xl border border-[#e8dcc4] bg-white p-6 sm:p-10">
          {sections.map((section, index) => (
            <section key={section.heading} className="space-y-3">
              <h2 className="font-serif text-xl text-[#1c1f4a]">
                {index + 1}. {section.heading}
              </h2>
              {section.body?.map((text) => (
                <p key={text} className="text-sm leading-relaxed text-[#5a5e7a]">{text}</p>
              ))}
              {section.points && (
                <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-[#5a5e7a]">
                  {section.points.map((point) => <li key={point}>{point}</li>)}
                </ul>
              )}
            </section>
          ))}

          <p className="border-t border-[#e8dcc4] pt-6 text-sm text-[#5a5e7a]">
            Questions about this page? <Link href="/contact" className="font-semibold text-[#b86a16] underline">Contact us</Link>.
          </p>
        </div>

        <nav aria-label="Policies" className="mt-6 flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm">
          {POLICIES.map((policy) => (
            <Link key={policy.href} href={policy.href} className="text-[#1c1f4a] hover:text-[#b86a16]">{policy.label}</Link>
          ))}
        </nav>
      </article>
    </main>
  );
}
