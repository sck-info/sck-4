"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/dashboard/offerings", label: "Offerings" },
  { href: "/dashboard/form-builder", label: "Form Builder" },
  { href: "/dashboard/locations", label: "Locations" },
  { href: "/dashboard/feedbacks", label: "Feedbacks & Reviews" },
];

/** Section tabs shared by the Offerings Config pages. */
export function OfferingsConfigTabs() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Offerings configuration"
      className="inline-flex max-w-full gap-1 overflow-x-auto rounded-lg bg-muted p-1"
    >
      {TABS.map((tab) => {
        const active = pathname === tab.href || pathname.startsWith(`${tab.href}/`);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
              active
                ? "bg-white text-[#1c1f4a] shadow-sm"
                : "text-muted-foreground hover:text-[#1c1f4a]"
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
