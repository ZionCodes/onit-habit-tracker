import { Ionicons } from '@expo/vector-icons';
import { View } from 'react-native';

import { T, type IconName } from './ui';
import { withAlpha } from '@/lib/theme';
import type { Habit } from '@/lib/types';

/** Habit icons are stored in `habit.emoji`: either an emoji, or "ion:<Ionicons name>". */
export const ICON_PREFIX = 'ion:';

export const isGlyph = (value: string) => value.startsWith(ICON_PREFIX);
export const glyphName = (value: string) => value.slice(ICON_PREFIX.length) as IconName;

/** The picker's icon set: one family (Ionicons, filled), grouped loosely by theme. */
export const HABIT_ICONS: IconName[] = [
  'book', 'school', 'language', 'create', 'code-slash', 'bulb',
  'water', 'nutrition', 'cafe', 'leaf', 'medkit', 'bed',
  'walk', 'footsteps', 'bicycle', 'barbell', 'fitness', 'body',
  'heart', 'happy', 'sunny', 'moon', 'flower', 'paw',
  'musical-notes', 'brush', 'camera', 'game-controller', 'phone-portrait', 'ban',
  'wallet', 'cash', 'home', 'people', 'chatbubbles', 'time',
];

export const DEFAULT_ICON = `${ICON_PREFIX}checkmark-circle`;

/** Circular tile with the habit's icon (or emoji) on a tint of its colour. */
export function HabitIcon({ habit, size = 44 }: { habit: Pick<Habit, 'emoji' | 'color'>; size?: number }) {
  const value = habit.emoji || DEFAULT_ICON;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: withAlpha(habit.color, 0.18),
        alignItems: 'center',
        justifyContent: 'center',
      }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {isGlyph(value) ? (
        <Ionicons name={glyphName(value)} size={Math.round(size * 0.5)} color={habit.color} />
      ) : (
        <T size={Math.round(size * 0.46)}>{value}</T>
      )}
    </View>
  );
}
