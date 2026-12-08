import { ClipboardListIcon as ClipboardListBold } from '@solar-icons/react-native/bold/clipboard-list';
import { HomeIcon as HomeBold } from '@solar-icons/react-native/bold/home';
import { MagnifierIcon as MagnifierBold } from '@solar-icons/react-native/bold/magnifier';
import { UserIcon as UserBold } from '@solar-icons/react-native/bold/user';
import { ClipboardListIcon } from '@solar-icons/react-native/linear/clipboard-list';
import { HomeIcon } from '@solar-icons/react-native/linear/home';
import { MagnifierIcon } from '@solar-icons/react-native/linear/magnifier';
import { UserIcon } from '@solar-icons/react-native/linear/user';
import { Tabs } from 'expo-router';
import React from 'react';
import { tabBarScreenOptions, tabIcon } from '@/components/home';
import { NotificationTapHandler } from '@/lib/notifications';

/** Clinic shell (Stitch bottom nav): Home · Search · Requests · Profile. */
export default function ClinicLayout() {
  return (
    <>
      <NotificationTapHandler />
      <Tabs screenOptions={tabBarScreenOptions}>
        <Tabs.Screen
          name="clinic-dashboard"
          options={{ title: 'Home', tabBarIcon: tabIcon(HomeIcon, HomeBold) }}
        />
        <Tabs.Screen
          name="clinic-search"
          options={{ title: 'Search', tabBarIcon: tabIcon(MagnifierIcon, MagnifierBold) }}
        />
        <Tabs.Screen
          name="clinic-requests"
          options={{ title: 'Requests', tabBarIcon: tabIcon(ClipboardListIcon, ClipboardListBold) }}
        />
        <Tabs.Screen
          name="clinic-profile"
          options={{ title: 'Profile', tabBarIcon: tabIcon(UserIcon, UserBold) }}
        />
      </Tabs>
    </>
  );
}
