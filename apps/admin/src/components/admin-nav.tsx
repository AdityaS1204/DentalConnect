"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "./icons";

type NavLink = {
  href: string;
  label: string;
  icon: IconName;
  match: (p: string) => boolean;
  badge?: "clinics" | "consultants";
};

const LINKS: NavLink[] = [
  { href: "/", label: "Overview", icon: "dashboard", match: (p) => p === "/" },
  {
    href: "/clinic",
    label: "Clinics",
    icon: "clinic",
    match: (p) => p.startsWith("/clinic"),
    badge: "clinics",
  },
  {
    href: "/consultant",
    label: "Specialists",
    icon: "specialist",
    match: (p) => p.startsWith("/consultant"),
    badge: "consultants",
  },
  { href: "/requests", label: "Live Requests", icon: "sensors", match: (p) => p.startsWith("/requests") },
  { href: "/activity", label: "Activity Log", icon: "history", match: (p) => p.startsWith("/activity") },
];

/** Sidebar navigation (Stitch "Admin Web Panel"); badges show pending reviews. */
export function AdminNav({ pending }: { pending: { clinics: number; consultants: number } }) {
  const pathname = usePathname();
  return (
    <nav className="flex gap-1 overflow-x-auto md:flex-col" aria-label="Admin sidebar">
      {LINKS.map((l) => {
        const active = l.match(pathname);
        const count = l.badge ? pending[l.badge] : 0;
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={active ? "page" : undefined}
            className={`flex shrink-0 items-center justify-between gap-3 rounded-md px-3 py-2 text-sm font-semibold tracking-[0.1px] transition-colors duration-[120ms] ${
              active
                ? "bg-primary-soft text-on-primary-soft"
                : "text-on-surface-variant hover:bg-surface-low"
            }`}
          >
            <span className="flex items-center gap-3">
              <Icon name={l.icon} className="text-lg" />
              {l.label}
            </span>
            {count > 0 && (
              <span className="rounded-full bg-primary px-2 py-0.5 text-[11px] leading-[14px] font-semibold tabular-nums text-on-primary">
                {count}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
