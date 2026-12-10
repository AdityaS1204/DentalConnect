"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "Dashboard", match: (p: string) => p === "/" },
  { href: "/clinic", label: "Clinics", match: (p: string) => p.startsWith("/clinic") },
  { href: "/consultant", label: "Specialists", match: (p: string) => p.startsWith("/consultant") },
  { href: "/requests", label: "Requests", match: (p: string) => p.startsWith("/requests") },
  { href: "/activity", label: "Activity log", match: (p: string) => p.startsWith("/activity") },
];

export function AdminNav() {
  const pathname = usePathname();
  return (
    <nav className="flex flex-wrap gap-1" aria-label="Admin sections">
      {LINKS.map((l) => {
        const active = l.match(pathname);
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={active ? "page" : undefined}
            className={`rounded-full px-4 py-1.5 text-sm font-semibold ${
              active
                ? "bg-primary-soft text-on-primary-soft"
                : "text-on-surface-variant hover:bg-surface-container"
            }`}
          >
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}
