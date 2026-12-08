import { CalendarCheckIcon as CalendarCheckBold } from '@solar-icons/react-native/bold/calendar-check';
import { HomeIcon as HomeBold } from '@solar-icons/react-native/bold/home';
import { InboxIcon as InboxBold } from '@solar-icons/react-native/bold/inbox';
import { UserIcon as UserBold } from '@solar-icons/react-native/bold/user';
import { CalendarCheckIcon } from '@solar-icons/react-native/linear/calendar-check';
import { HomeIcon } from '@solar-icons/react-native/linear/home';
import { InboxIcon } from '@solar-icons/react-native/linear/inbox';
import { UserIcon } from '@solar-icons/react-native/linear/user';
import { Tabs } from 'expo-router';
import React from 'react';
import { tabBarScreenOptions, tabIcon } from '@/components/home';
import { NotificationTapHandler } from '@/lib/notifications';

/** Consultant shell (Stitch bottom nav): Home · Requests · Availability · Profile. */
export default function ConsultantLayout() {
  return (
    <>
      <NotificationTapHandler />
      <Tabs screenOptions={tabBarScreenOptions}>
        <Tabs.Screen
          name="consultant-dashboard"
          options={{ title: 'Home', tabBarIcon: tabIcon(HomeIcon, HomeBold) }}
        />
        <Tabs.Screen
          name="consultant-requests"
          options={{ title: 'Requests', tabBarIcon: tabIcon(InboxIcon, InboxBold) }}
        />
        <Tabs.Screen
          name="consultant-availability"
          options={{ title: 'Availability', tabBarIcon: tabIcon(CalendarCheckIcon, CalendarCheckBold) }}
        />
        <Tabs.Screen
          name="consultant-profile"
          options={{ title: 'Profile', tabBarIcon: tabIcon(UserIcon, UserBold) }}
        />
      </Tabs>
    </>
  );
}
