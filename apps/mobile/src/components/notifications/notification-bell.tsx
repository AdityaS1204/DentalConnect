import { badgeLabel } from '@dc/shared';
import { BellIcon } from '@solar-icons/react-native/linear/bell';
import { router } from 'expo-router';
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useUnreadCount } from './use-unread-count';

/** Header bell: opens the inbox; a small count sits on its corner while anything is unread. */
export function NotificationBell() {
  const count = useUnreadCount();
  const label = badgeLabel(count);
  return (
    <Pressable
      onPress={() => router.push('/notifications')}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={count ? `Notifications, ${count} unread` : 'Notifications'}
      className="h-10 w-10 items-center justify-center rounded-full border border-light-outline-variant/60 bg-light-surface-container-lowest">
      <BellIcon size={20} color="#181D19" />
      {label ? (
        <View
          testID="notification-badge"
          className="absolute -right-1 -top-1 h-[18px] min-w-[18px] items-center justify-center rounded-full border-2 border-light-surface bg-light-error px-1">
          <Text className="font-label text-[10px] leading-[12px] text-light-on-error">{label}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}
