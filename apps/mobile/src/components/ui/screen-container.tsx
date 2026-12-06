import React from 'react';
import { View } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

export interface ScreenContainerProps {
  children: React.ReactNode;
  edges?: readonly Edge[];
  className?: string;
}

/** Light (Material 3) safe-area screen wrapper used across auth and dashboard screens. */
export function ScreenContainer({
  children,
  edges = ['top', 'bottom'],
  className,
}: ScreenContainerProps) {
  return (
    <View className="flex-1 bg-light-surface">
      <SafeAreaView edges={edges} className={`flex-1 ${className ?? ''}`}>
        {children}
      </SafeAreaView>
    </View>
  );
}
