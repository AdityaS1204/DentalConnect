import { mapGeocodeToLocationFields, type ResolvedLocationFields } from '@dc/shared';
import { MapPointIcon } from '@solar-icons/react-native/linear/map-point';
import * as Location from 'expo-location';
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

/** Resolved address fields plus the raw device coordinates. */
export type ResolvedLocation = ResolvedLocationFields & {
  latitude: number;
  longitude: number;
};

export interface UseCurrentLocationButtonProps {
  /** Called with the reverse-geocoded fields + coordinates once resolved. */
  onResolved: (location: ResolvedLocation) => void;
  label?: string;
}

/**
 * "Use my current location" — requests foreground permission, reads the device
 * position, reverse-geocodes it (on-device OS geocoder, no API key), and hands
 * the mapped address fields back so onboarding forms can skip manual entry.
 */
export function UseCurrentLocationButton({
  onResolved,
  label = 'Use my current location',
}: UseCurrentLocationButtonProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handlePress = async () => {
    setError(null);
    setLoading(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setError('Location permission denied. Enter your address manually.');
        return;
      }
      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const [address] = await Location.reverseGeocodeAsync({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      });
      onResolved({
        ...mapGeocodeToLocationFields(address),
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      });
    } catch {
      setError('Could not fetch your location. Enter your address manually.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View className="gap-gutter-xs">
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ busy: loading }}
        disabled={loading}
        onPress={() => void handlePress()}
        className="flex-row items-center justify-center gap-gutter-sm rounded-full border border-light-primary/50 bg-light-primary-soft px-gutter-lg py-gutter-md active:opacity-90">
        {loading ? (
          <ActivityIndicator color="#006A3B" />
        ) : (
          <MapPointIcon size={18} color="#006A3B" />
        )}
        <Text className="font-label text-label-lg text-light-on-primary-soft">{label}</Text>
      </Pressable>
      {error ? <Text className="font-body text-body-sm text-light-error">{error}</Text> : null}
    </View>
  );
}
