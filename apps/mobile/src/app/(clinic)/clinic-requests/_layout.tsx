import { Stack } from 'expo-router';
import React from 'react';

// Deep links (e.g. "Request Consultation" from a specialist profile) still get
// "My Consultations" underneath so Back lands on the list.
export const unstable_settings = { initialRouteName: 'index' };

/** Requests tab stack: My Consultations → New Request / Consultation Details. */
export default function ClinicRequestsLayout() {
  return <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }} />;
}
