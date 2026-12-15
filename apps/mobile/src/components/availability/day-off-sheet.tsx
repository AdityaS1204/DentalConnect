import { toDateKey, WEEKDAY_SHORT } from '@dc/shared';
import React, { useMemo } from 'react';
import { ScrollView, View } from 'react-native';
import { Sheet } from '@/components/ui';
import { Chip } from './chip';

const DAYS_AHEAD = 60;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2026-12-24" → "Thu 24 Dec" (local date). */
export function formatDayOff(key: string): string {
  const [y, m, d] = key.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return `${WEEKDAY_SHORT[date.getDay()]} ${d} ${MONTHS[m - 1]}`;
}

/** Pick a day off within the next 60 days; days already off are disabled. */
export function DayOffSheet({
  visible,
  taken,
  onClose,
  onPick,
}: {
  visible: boolean;
  taken: string[];
  onClose: () => void;
  onPick: (date: string) => void;
}) {
  const days = useMemo(() => {
    if (!visible) return [];
    const now = new Date();
    return Array.from({ length: DAYS_AHEAD }, (_, i) =>
      toDateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + i)),
    );
  }, [visible]);

  return (
    <Sheet visible={visible} onClose={onClose} title="Add Day Off">
      <ScrollView className="max-h-[360px]">
        <View className="flex-row flex-wrap gap-gutter-sm pb-gutter-md">
          {days.map((key) => (
            <Chip
              key={key}
              label={formatDayOff(key)}
              disabled={taken.includes(key)}
              onPress={() => {
                onPick(key);
                onClose();
              }}
            />
          ))}
        </View>
      </ScrollView>
    </Sheet>
  );
}
