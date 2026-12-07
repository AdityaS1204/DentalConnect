import { Image } from 'expo-image';
import React from 'react';
import { Text, View } from 'react-native';

/** "Dr. Vikas Singh" → "VS". */
export function initials(name: string): string {
  const parts = name
    .replace(/^dr\.?\s+/i, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return parts.slice(0, 2).map((p) => p[0]!.toUpperCase()).join('') || '?';
}

export interface AvatarProps {
  uri?: string | null;
  name: string;
  size: number;
  /** Border classes, e.g. Stitch's `border-2 border-light-primary/20`. */
  borderClassName?: string;
}

/** Round profile photo; falls back to initials on the soft-primary tint. */
export function Avatar({ uri, name, size, borderClassName = 'border border-light-outline-variant/60' }: AvatarProps) {
  const style = { width: size, height: size, borderRadius: size / 2 };
  if (uri) {
    return (
      <View className={`overflow-hidden ${borderClassName}`} style={style}>
        <Image
          source={{ uri }}
          style={{ width: '100%', height: '100%' }}
          contentFit="cover"
          accessibilityLabel={`${name} profile photo`}
        />
      </View>
    );
  }
  return (
    <View
      className={`items-center justify-center bg-light-primary-soft ${borderClassName}`}
      style={style}
      accessibilityLabel={`${name} initials`}>
      <Text className="font-headline text-light-on-primary-soft" style={{ fontSize: size * 0.36 }}>
        {initials(name)}
      </Text>
    </View>
  );
}
