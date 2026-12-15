import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { BrandIcon } from '@/components/brand/brand-icons';

/**
 * Signed-out landing (Stitch "Splash Screen"): green → white gradient, centred
 * brand lockup, "Get Started" CTA and the verified-network trust line. The
 * native splash is solid primary green, so the hand-off into this screen's
 * green top is seamless.
 */
export default function WelcomeScreen() {
  return (
    <View className="flex-1 bg-light-surface-container-lowest">
      <StatusBar style="light" />
      <Svg style={StyleSheet.absoluteFill} preserveAspectRatio="none" accessible={false}>
        <Defs>
          <LinearGradient id="welcome-bg" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#006A3B" />
            <Stop offset="0.5" stopColor="#268451" />
            <Stop offset="1" stopColor="#FFFFFF" />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#welcome-bg)" />
      </Svg>

      <SafeAreaView className="flex-1 items-center justify-between px-page-margin py-section">
        <View className="h-12" />

        <View
          accessibilityRole="header"
          accessibilityLabel="Dental Connect"
          className="flex-row items-center justify-center gap-gutter-md">
          <View className="h-11 w-11 items-center justify-center rounded-full bg-light-surface-container-lowest">
            <BrandIcon name="dentistry" size={20} color="#006A3B" />
          </View>
          <Text className="font-headline text-display-lg-mobile text-light-on-primary">
            Dental Connect
          </Text>
        </View>

        <View className="w-full items-center gap-gutter-md pb-gutter-md">
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/login')}
            className="w-full flex-row items-center justify-center gap-gutter-sm rounded-full bg-light-primary px-gutter-xl py-gutter-md active:bg-light-primary-container">
            <Text className="font-label text-label-lg text-light-on-primary">Get Started</Text>
            <BrandIcon name="arrowForward" size={16} color="#FFFFFF" />
          </Pressable>
          <View className="flex-row items-center gap-gutter-xs">
            <BrandIcon name="verifiedUser" size={14} color="#006A3B" />
            <Text className="font-label text-label-sm text-light-on-surface-variant">
              Verified Dental Referral Network
            </Text>
          </View>
        </View>
      </SafeAreaView>
    </View>
  );
}
