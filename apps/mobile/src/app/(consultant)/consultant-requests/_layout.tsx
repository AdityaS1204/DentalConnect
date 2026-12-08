import { Stack } from 'expo-router';
import React from 'react';

export const unstable_settings = { initialRouteName: 'index' };

/** Requests tab stack: Consultation Requests → Request Details. */
export default function ConsultantRequestsLayout() {
  return <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }} />;
}
