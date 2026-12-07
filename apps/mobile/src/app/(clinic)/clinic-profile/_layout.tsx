import { Stack } from 'expo-router';
import React from 'react';

/** Profile tab stack: My Profile → section editors. */
export default function ClinicProfileLayout() {
  return <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }} />;
}
