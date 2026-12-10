import {
  INBOX_PAGE_SIZE,
  listMyNotifications,
  markNotificationsRead,
  type InboxNotification,
} from '@dc/shared';
import { BellOffIcon } from '@solar-icons/react-native/linear/bell-off';
import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, Text, View } from 'react-native';
import { NotificationRow } from '@/components/notifications';
import { ContextualHeader } from '@/components/profile';
import { FormError, ScreenContainer } from '@/components/ui';
import { toErrorMessage } from '@/lib/error-message';
import { notificationHref, setAppBadge } from '@/lib/notifications';
import { useRealtimeRefresh } from '@/lib/realtime';
import { supabase } from '@/lib/supabase';

const back = () => (router.canGoBack() ? router.back() : router.navigate('/'));

/**
 * In-app inbox behind the header bell (both roles). Opening it marks what it
 * loaded as read, which clears the badge; rows that were unread stay tinted
 * for this visit so you can still tell what's new.
 */
export default function NotificationsScreen() {
  const [items, setItems] = useState<InboxNotification[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const newThisVisit = useRef(new Set<number>());
  const generation = useRef(0);

  const loadFirst = useCallback(async (manual = false) => {
    if (!supabase) return;
    const client = supabase;
    const gen = ++generation.current;
    if (manual) setRefreshing(true);
    try {
      const page = await listMyNotifications(client);
      if (gen !== generation.current) return;
      for (const n of page) if (!n.read_at) newThisVisit.current.add(n.id);
      setItems(page);
      setHasMore(page.length === INBOX_PAGE_SIZE);
      setError(null);
      if (page.some((n) => !n.read_at)) {
        await markNotificationsRead(client, page[0].id);
      }
      void setAppBadge(0);
    } catch (e) {
      if (gen === generation.current) setError(toErrorMessage(e, 'Could not load notifications.'));
    } finally {
      if (gen === generation.current) {
        setIsLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadFirst();
    }, [loadFirst]),
  );
  // Something new arrived (or a reconnect): show it straight away.
  useRealtimeRefresh(() => void loadFirst());

  const loadMore = async () => {
    if (!supabase || !hasMore || loadingMore || items.length === 0) return;
    setLoadingMore(true);
    try {
      const page = await listMyNotifications(supabase, items[items.length - 1].id);
      setItems((prev) => [...prev, ...page.filter((n) => !prev.some((p) => p.id === n.id))]);
      setHasMore(page.length === INBOX_PAGE_SIZE);
    } catch (e) {
      setError(toErrorMessage(e, 'Could not load older notifications.'));
    } finally {
      setLoadingMore(false);
    }
  };

  return (
    <ScreenContainer edges={['top', 'bottom']}>
      <ContextualHeader title="Notifications" onBack={back} />
      {isLoading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color="#006A3B" />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(n) => String(n.id)}
          renderItem={({ item }) => {
            const href = notificationHref(item.data);
            return (
              <NotificationRow
                n={item}
                unread={newThisVisit.current.has(item.id)}
                onPress={href ? () => router.push(href as never) : undefined}
              />
            );
          }}
          ItemSeparatorComponent={() => <View className="mx-page-margin h-px bg-light-outline-variant/40" />}
          ListHeaderComponent={
            error ? (
              <View className="px-page-margin pt-gutter-md">
                <FormError message={error} />
              </View>
            ) : undefined
          }
          ListEmptyComponent={
            <View className="items-center gap-gutter-xs px-page-margin pt-section">
              <View className="h-14 w-14 items-center justify-center rounded-full bg-light-surface-container">
                <BellOffIcon size={26} color="#3F4941" />
              </View>
              <Text className="font-title text-title-md text-light-on-surface">
                You&apos;re all caught up
              </Text>
              <Text className="text-center font-body text-body-sm text-light-on-surface-variant">
                Updates on your requests and cases will show up here.
              </Text>
            </View>
          }
          ListFooterComponent={
            loadingMore ? <ActivityIndicator className="py-gutter-md" color="#006A3B" /> : undefined
          }
          onEndReached={() => void loadMore()}
          onEndReachedThreshold={0.4}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void loadFirst(true)} />}
          contentContainerClassName="pb-section"
        />
      )}
    </ScreenContainer>
  );
}
