import { notificationTime, type InboxNotification } from '@dc/shared';
import { CheckCircleIcon } from '@solar-icons/react-native/bold/check-circle';
import { ClipboardAddIcon } from '@solar-icons/react-native/bold/clipboard-add';
import { ClipboardListIcon } from '@solar-icons/react-native/bold/clipboard-list';
import { CloseCircleIcon } from '@solar-icons/react-native/bold/close-circle';
import { InfoCircleIcon } from '@solar-icons/react-native/bold/info-circle';
import { UserHeartIcon } from '@solar-icons/react-native/bold/user-heart';
import { VerifiedCheckIcon } from '@solar-icons/react-native/bold/verified-check';
import React from 'react';
import { Pressable, Text, View } from 'react-native';

type IconComp = typeof InfoCircleIcon;
type Look = { Icon: IconComp; bg: string; color: string };

const PRIMARY = { bg: 'bg-light-primary-soft', color: '#006A3B' };
const NEUTRAL = { bg: 'bg-light-surface-container', color: '#3F4941' };
const ERROR = { bg: 'bg-light-error-container', color: '#93000A' };

/** Icon + tint per notification kind; unknown kinds fall back to an info icon. */
export function notificationLook(kind: string): Look {
  switch (kind) {
    case 'consultation.new':
    case 'consultation.open_new':
      return { Icon: ClipboardAddIcon, ...PRIMARY };
    case 'reaction.interested':
      return { Icon: UserHeartIcon, ...PRIMARY };
    case 'reaction.selected':
    case 'consultation.accepted':
    case 'consultation.completed':
      return { Icon: CheckCircleIcon, ...PRIMARY };
    case 'account.verified':
      return { Icon: VerifiedCheckIcon, ...PRIMARY };
    case 'consultation.declined':
    case 'consultation.cancelled':
      return { Icon: CloseCircleIcon, ...ERROR };
    case 'reaction.filled':
      return { Icon: ClipboardListIcon, ...NEUTRAL };
    default:
      return { Icon: InfoCircleIcon, ...NEUTRAL };
  }
}

/** One inbox row. `unread` tints it for this visit even after it's been marked read. */
export function NotificationRow({
  n,
  unread,
  onPress,
}: {
  n: InboxNotification;
  unread: boolean;
  onPress?: () => void;
}) {
  const { Icon, bg, color } = notificationLook(n.kind);
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`${unread ? 'Unread. ' : ''}${n.title}. ${n.body}`}
      className={`flex-row gap-gutter-md px-page-margin py-gutter-md ${unread ? 'bg-light-primary-soft/40' : ''}`}>
      <View className={`h-10 w-10 items-center justify-center rounded-full ${bg}`}>
        <Icon size={20} color={color} />
      </View>
      <View className="flex-1 gap-0.5">
        <View className="flex-row items-center gap-gutter-xs">
          <Text className="shrink font-title text-title-sm text-light-on-surface" numberOfLines={1}>
            {n.title}
          </Text>
          <Text className="ml-auto font-body text-body-sm text-light-on-surface-variant">
            {notificationTime(n.created_at)}
          </Text>
        </View>
        <Text className="font-body text-body-sm text-light-on-surface-variant" numberOfLines={3}>
          {n.body}
        </Text>
      </View>
      {unread ? <View testID="unread-dot" className="mt-1.5 h-2 w-2 rounded-full bg-light-primary" /> : null}
    </Pressable>
  );
}
