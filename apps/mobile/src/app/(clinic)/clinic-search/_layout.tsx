import { Stack } from 'expo-router';
import React from 'react';

/** Search tab stack: Find a Consultant → specialist profile. */
export default function ClinicSearchLayout() {
  return <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }} />;
}
