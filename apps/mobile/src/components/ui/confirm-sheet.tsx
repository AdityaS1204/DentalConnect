import React, { useEffect } from 'react';
import { Text, View } from 'react-native';
import { warningHaptic } from '@/lib/haptics';
import { Button } from './button';
import { FormError } from './form-error';
import { Sheet } from './sheet';

export interface ConfirmSheetProps {
  visible: boolean;
  title: string;
  message: string;
  /** Says exactly what happens, e.g. "Cancel This Request" — never "OK". */
  confirmLabel: string;
  /** The way out, e.g. "Keep Request". */
  dismissLabel?: string;
  /** `danger` for things that cannot be undone. */
  tone?: 'danger' | 'primary';
  /** Return a promise: the sheet closes when it succeeds and stays open (with the error) when it fails. */
  onConfirm: () => Promise<boolean>;
  onClose: () => void;
  /** Shown inside the sheet when confirming failed. */
  error?: string | null;
}

/**
 * Second step for actions that cannot be undone. Reversible actions should act at
 * once and offer Undo instead (see runWithUndo).
 */
export function ConfirmSheet({
  visible,
  title,
  message,
  confirmLabel,
  dismissLabel = 'Not now',
  tone = 'danger',
  onConfirm,
  onClose,
  error,
}: ConfirmSheetProps) {
  useEffect(() => {
    if (visible && tone === 'danger') warningHaptic();
  }, [visible, tone]);

  return (
    <Sheet visible={visible} onClose={onClose} title={title}>
      <View className="gap-section">
        <Text className="text-center font-body text-body-md text-light-on-surface-variant">{message}</Text>
        <FormError message={error ?? null} />
        <View className="flex-row gap-gutter-md">
          <Button label={dismissLabel} variant="outline" size="md" className="flex-1" onPress={onClose} />
          <Button
            label={confirmLabel}
            variant={tone}
            size="md"
            className="flex-1"
            onPress={async () => {
              const ok = await onConfirm();
              if (ok) onClose();
              return ok;
            }}
          />
        </View>
      </View>
    </Sheet>
  );
}
