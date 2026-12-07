import React from 'react';

const ACTIVE = '#006A3B';
const INACTIVE = '#3F4941';

type IconComponent = React.ComponentType<{ size?: number; color?: string }>;

/** Stitch bottom navigation: white bar, hairline top border, filled icon + green when active. */
export const tabBarScreenOptions = {
  headerShown: false,
  tabBarActiveTintColor: ACTIVE,
  tabBarInactiveTintColor: INACTIVE,
  tabBarStyle: {
    backgroundColor: '#FFFFFF',
    borderTopColor: 'rgba(190, 202, 190, 0.6)',
    borderTopWidth: 1,
  },
  tabBarLabelStyle: { fontFamily: 'InstrumentSans_600SemiBold', fontSize: 11 },
} as const;

/** Tab icon that swaps the linear glyph for the bold one when focused. */
export function tabIcon(Linear: IconComponent, Bold: IconComponent) {
  function TabIcon({ focused }: { focused: boolean }) {
    const Glyph = focused ? Bold : Linear;
    return <Glyph size={24} color={focused ? ACTIVE : INACTIVE} />;
  }
  return TabIcon;
}
