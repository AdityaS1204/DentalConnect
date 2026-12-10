import type { VerificationStatus } from '@dc/shared';
import { CheckCircleIcon } from '@solar-icons/react-native/bold/check-circle';
import React from 'react';
import { Text, View } from 'react-native';

const STYLES: Record<VerificationStatus, { label: string; bg: string; fg: string; icon: string }> = {
  verified: { label: 'Verified', bg: 'bg-success-container', fg: 'text-on-success-container', icon: '#14532D' },
  pending: { label: 'Under review', bg: 'bg-warning-container', fg: 'text-on-warning-container', icon: '#78350F' },
  rejected: { label: 'Rejected', bg: 'bg-light-error-container', fg: 'text-light-on-error-container', icon: '#93000A' },
  suspended: { label: 'Suspended', bg: 'bg-light-error-container', fg: 'text-light-on-error-container', icon: '#93000A' },
  incomplete: {
    label: 'Incomplete',
    bg: 'bg-light-surface-container-high',
    fg: 'text-light-on-surface-variant',
    icon: '#3F4941',
  },
};

/** Verification status pill. `withIcon` = the identity-card variant (check icon, px-3 py-1). */
export function StatusChip({ status, withIcon }: { status: VerificationStatus; withIcon?: boolean }) {
  const s = STYLES[status];
  return (
    <View
      className={`flex-row items-center gap-1 self-center rounded-full ${s.bg} ${withIcon ? 'px-3 py-1' : 'px-2.5 py-0.5'}`}>
      {withIcon && status === 'verified' ? <CheckCircleIcon size={14} color={s.icon} /> : null}
      <Text className={`font-label text-label-sm ${s.fg}`}>{s.label}</Text>
    </View>
  );
}
