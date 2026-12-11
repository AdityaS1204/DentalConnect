const TONES = {
  success: "bg-success-container text-on-success-container",
  warning: "bg-warning-container text-on-warning-container",
  error: "bg-error-container text-on-error-container",
  neutral: "bg-surface-container text-on-surface-variant",
  primary: "bg-primary-soft text-on-primary-soft",
} as const;

const STATUS: Record<string, { label: string; tone: keyof typeof TONES }> = {
  // accounts
  verified: { label: "Verified", tone: "success" },
  pending: { label: "Pending", tone: "warning" },
  incomplete: { label: "Incomplete", tone: "neutral" },
  rejected: { label: "Rejected", tone: "error" },
  suspended: { label: "Suspended", tone: "error" },
  // consultations
  accepted: { label: "Accepted", tone: "primary" },
  declined: { label: "Declined", tone: "neutral" },
  cancelled: { label: "Cancelled", tone: "neutral" },
  completed: { label: "Completed", tone: "success" },
  expired: { label: "Expired", tone: "neutral" },
  // reactions
  interested: { label: "Interested", tone: "primary" },
  withdrawn: { label: "Withdrawn", tone: "neutral" },
  selected: { label: "Selected", tone: "success" },
  filled: { label: "Position filled", tone: "neutral" },
};

/** Coloured pill for any account, consultation or reaction status. */
export function StatusBadge({ status, label }: { status: string; label?: string }) {
  const s = STATUS[status] ?? { label: status, tone: "neutral" as const };
  return (
    <span className={`inline-block shrink-0 rounded-full px-2.5 py-1 text-[11px] leading-[14px] font-semibold tracking-[0.3px] ${TONES[s.tone]}`}>
      {label ?? s.label}
    </span>
  );
}
