import Link from "next/link";
import type { ReactNode } from "react";

/** Page title block (display-lg Outfit) with an optional right-hand slot. */
export function PageHeader({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children?: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex flex-col gap-1">
        <h1 className="font-display text-[28px] leading-[34px] font-bold tracking-[-0.4px] text-on-surface md:text-[36px] md:leading-[42px] md:tracking-[-0.5px]">
          {title}
        </h1>
        {description && <p className="text-sm text-on-surface-variant">{description}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-3">{children}</div>}
    </header>
  );
}

/** Pill segmented control whose options are links (keeps server rendering). */
export function Segmented({
  options,
  value,
  label,
}: {
  options: { value: string; label: string; href: string }[];
  value: string;
  label: string;
}) {
  return (
    <nav aria-label={label} className="inline-flex flex-wrap gap-1 rounded-full bg-surface-container p-1">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Link
            key={o.value}
            href={o.href}
            aria-current={active ? "page" : undefined}
            className={`rounded-full px-4 py-2 text-xs leading-4 font-semibold tracking-[0.2px] transition-colors duration-[120ms] ${
              active ? "bg-primary text-on-primary" : "text-on-surface-variant hover:text-on-surface"
            }`}
          >
            {o.label}
          </Link>
        );
      })}
    </nav>
  );
}

/** KPI tile; `highlight` uses the primary-soft surface from the design. */
export function KpiCard({
  label,
  value,
  href,
  highlight,
  compact,
}: {
  label: string;
  value: number;
  href?: string;
  highlight?: boolean;
  compact?: boolean;
}) {
  const cls = `flex h-full flex-col gap-1 rounded-lg border p-4 transition-colors duration-[120ms] ${
    highlight
      ? "border-primary/20 bg-primary-soft"
      : "border-outline-variant/60 bg-surface-lowest"
  } ${href ? "hover:border-primary" : ""}`;
  const body = (
    <>
      <span
        className={`text-xs leading-4 font-semibold tracking-[0.2px] ${
          highlight ? "text-on-primary-soft" : "text-on-surface-variant"
        }`}
      >
        {label}
      </span>
      <span
        className={`font-display font-semibold tabular-nums ${
          compact ? "text-xl leading-[26px]" : "text-2xl leading-[30px] tracking-[-0.25px]"
        } ${highlight ? "text-primary" : "text-on-surface"}`}
      >
        {value}
      </span>
    </>
  );
  return href ? (
    <Link href={href} className={cls}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/** Empty-state box used under tables and lists. */
export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-lg border border-dashed border-outline-variant bg-surface-low p-6 text-center text-sm text-on-surface-variant">
      {children}
    </p>
  );
}

/** Small outlined / filled pill button-link used in table action cells. */
export const pillButton = {
  outline:
    "inline-flex items-center rounded-full border border-outline-variant px-3 py-1.5 text-[11px] leading-[14px] font-semibold tracking-[0.3px] text-on-surface hover:bg-surface-low",
  filled:
    "inline-flex items-center rounded-full bg-primary px-3 py-1.5 text-[11px] leading-[14px] font-semibold tracking-[0.3px] text-on-primary hover:bg-primary-container disabled:opacity-60",
};
