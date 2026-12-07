import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { memo, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withSpring, withTiming, type CSSTransitionProperties } from 'react-native-reanimated';

import { HabitIcon } from './HabitIcon';
import { Heatmap } from './Heatmap';
import { ProgressBar, T } from './ui';
import { formatShort } from '@/lib/date';
import { formatAmount, periodWord } from '@/lib/habits';
import { formatStreak, habitStats, isDone, isDue, isOver, pauseEnd, periodTotal, weekCount, type Skips } from '@/lib/stats';
import { ciKey, useStore } from '@/lib/store';
import { CSS_EASE_OUT, EASE_OUT, MOTION, R, S, surface, useTheme, withAlpha } from '@/lib/theme';
import { showToast } from '@/lib/toast';
import type { Habit } from '@/lib/types';

// The check fills in rather than snapping (Reanimated CSS transition, UI thread).
const CHECK_FILL: CSSTransitionProperties = {
  transitionProperty: ['backgroundColor', 'borderColor'],
  transitionDuration: MOTION.stateMs,
  transitionTimingFunction: CSS_EASE_OUT,
};

const CELL = 10;
const GAP = 3;

/** Open the log-amount sheet for a measurable habit on a given day. */
export function openLogSheet(habitId: string, date: string) {
  router.push({ pathname: '/habit/log', params: { id: habitId, date } });
}

/**
 * Adds one step (or toggles, for yes/no habits). Unchecking something that was done
 * offers Undo. Haptic and visual feedback land on the same frame.
 */
function useCheckIn(habit: Habit, date: string, value: number | undefined, carried: number) {
  const scale = useSharedValue(1);
  const reduceMotion = useReducedMotion();
  const current = value ?? 0;
  const meets = (v: number | undefined) => doneWith(habit, v, carried);

  const apply = (next: number | null) => {
    const store = useStore.getState();
    const previous = store.checkIns[ciKey(habit.id, date)] ?? null;
    const wasDone = meets(value);
    if (next === null) store.clearDay(habit.id, date);
    else store.setValue(habit.id, date, next);
    const nowDone = next !== null && meets(next);
    // A quick press-in, then settle; completing something earns a small overshoot.
    if (!reduceMotion) scale.set(withSequence(withTiming(0.9, { duration: 90, easing: EASE_OUT }), withSpring(1, nowDone && !wasDone ? MOTION.pop : MOTION.snap)));
    if (!wasDone && nowDone) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    else Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (wasDone && !nowDone) {
      showToast(isOver(habit, next ?? undefined) ? `Over the limit for ${habit.name}` : `${habit.name} unchecked`, {
        label: 'Undo',
        onPress: () => useStore.getState().restoreCheckIn(habit.id, date, previous),
      });
    }
  };

  const primary = () => (habit.type === 'simple' ? apply(current >= 1 ? null : 1) : apply(current + habit.step));
  return { primary, scale };
}

/** Done with `value` logged on the day, counting `carried` from earlier days for week/month totals. */
function doneWith(habit: Habit, value: number | undefined, carried: number) {
  if (habit.schedule.kind === 'total') return carried + (value ?? 0) >= habit.target;
  return isDone(habit, value);
}

export function CheckButton({
  habit,
  date,
  value,
  carried = 0,
  size = 48,
}: {
  habit: Habit;
  date: string;
  value: number | undefined;
  /** Week/month totals: the amount logged on earlier days of the period. */
  carried?: number;
  size?: number;
}) {
  const { c } = useTheme();
  const { primary, scale } = useCheckIn(habit, date, value, carried);
  const done = doneWith(habit, value, carried);
  const over = isOver(habit, value);
  const measurable = habit.type !== 'simple';
  const icon = over ? 'alert' : !measurable || done ? 'checkmark' : 'add';
  const fill = over ? c.danger : habit.color;
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));

  return (
    <Pressable
      onPress={primary}
      onLongPress={measurable ? () => openLogSheet(habit.id, date) : undefined}
      // Fire before the Today list's drag gesture takes over (it starts at 400 ms).
      delayLongPress={300}
      hitSlop={8}
      accessibilityRole="checkbox"
      accessibilityLabel={
        measurable ? `Add ${formatAmount(habit.step)} ${habit.unit} to ${habit.name}` : `${habit.name}, ${done ? 'done' : 'not done'}`
      }
      accessibilityHint={measurable ? 'Long press to type an exact amount' : undefined}
      accessibilityState={{ checked: done }}
    >
      <Animated.View
        style={[
          styles.check,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: done || over ? fill : withAlpha(habit.color, 0.1),
            borderColor: done || over ? fill : withAlpha(habit.color, 0.5),
          },
          CHECK_FILL,
          animated,
        ]}
      >
        <Ionicons name={icon} size={Math.round(size * 0.5)} color={done || over ? c.onAccent : habit.color} />
      </Animated.View>
    </Pressable>
  );
}

/** `value` is the day's amount, or the period's total so far for week/month totals. */
export function progressText(habit: Habit, value: number | undefined) {
  if (habit.type === 'simple') return null;
  if (habit.schedule.kind === 'total') {
    const amounts = `${formatAmount(value ?? 0)} / ${formatAmount(habit.target)}`;
    return [amounts, habit.unit, `this ${periodWord(habit.schedule.period)}`].filter(Boolean).join(' ');
  }
  if (habit.goal_dir === 'atMost') {
    if (value === undefined) return `Limit ${formatAmount(habit.target)} ${habit.unit}`.trim();
    return `${formatAmount(value)} / max ${formatAmount(habit.target)} ${habit.unit}`.trim();
  }
  return `${formatAmount(value ?? 0)} / ${formatAmount(habit.target)} ${habit.unit}`.trim();
}

export const HabitCard = memo(function HabitCard({
  habit,
  values,
  skips,
  detailed,
  date,
  onLongPress,
  dragging,
}: {
  habit: Habit;
  values: Record<string, number>;
  skips: Skips;
  detailed: boolean;
  date: string;
  onLongPress?: () => void;
  dragging?: boolean;
}) {
  const { c, scheme } = useTheme();
  const weekStart = useStore((s) => s.settings.weekStart);
  const value = values[date];
  const amount = periodTotal(habit, values, date, weekStart);
  const done = doneWith(habit, value, amount - (value ?? 0));
  const over = isOver(habit, value);
  const skipped = !!skips[date];
  const due = isDue(habit, values, date, weekStart, skips);
  // Streaks walk the whole history; only redo them when this habit's data changes.
  const stats = useMemo(() => habitStats(habit, values, date, weekStart, skips), [habit, values, date, weekStart, skips]);
  const [width, setWidth] = useState(0);
  const weeks = Math.max(1, Math.floor((width + GAP) / (CELL + GAP)));
  const progress = progressText(habit, amount);
  const resting = !due && !done;
  const pausedUntil = pauseEnd(skips, date);

  let status: string;
  let flame = false;
  if (pausedUntil) status = `Paused until ${formatShort(pausedUntil)}`;
  else if (skipped) status = 'Skipped';
  else if (habit.schedule.kind === 'weekly') {
    const n = weekCount(habit, values, date, weekStart);
    status = `${Math.min(n, habit.schedule.times)} of ${habit.schedule.times} this week`;
  } else if (resting) status = 'Rest day';
  else if (stats.currentStreak > 0) {
    status = formatStreak(stats.currentStreak, stats.streakUnit);
    flame = true;
  } else status = 'No streak yet';

  return (
    // A full-width card highlights on press rather than scaling; scaling reads as the screen squishing.
    <Pressable
      onPress={() => router.push({ pathname: '/habit/[id]', params: { id: habit.id } })}
      onLongPress={onLongPress}
      delayLongPress={350}
      pressRetentionOffset={16}
      accessibilityRole="button"
      accessibilityLabel={`${habit.name}. ${status}${progress ? `. ${progress}` : ''}`}
      accessibilityHint={onLongPress ? 'Opens the habit. Long press and drag to reorder.' : 'Opens the habit.'}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: pressed ? c.cardAlt : c.card, borderColor: dragging ? habit.color : 'transparent' },
        surface(scheme),
      ]}
    >
      <View style={[styles.header, resting && { opacity: 0.5 }]}>
        <HabitIcon habit={habit} />
        <View style={{ flex: 1 }}>
          <T variant="headline" numberOfLines={1}>
            {habit.name}
          </T>
          <View style={styles.meta}>
            {flame ? <Ionicons name="flame" size={14} color={habit.color} /> : null}
            <T variant="footnote" muted num numberOfLines={1}>
              {status}
            </T>
            {progress ? (
              <T variant="footnote" weight="semibold" num numberOfLines={1} color={over ? c.danger : done ? c.text : c.muted} style={{ marginLeft: S.sm }}>
                {progress}
              </T>
            ) : null}
          </View>
        </View>
        <CheckButton habit={habit} date={date} value={value} carried={amount - (value ?? 0)} />
      </View>

      {habit.type !== 'simple' ? (
        <View style={{ marginTop: S.md }}>
          <ProgressBar ratio={amount / habit.target} color={over ? c.danger : habit.color} height={4} />
        </View>
      ) : null}

      {detailed ? (
        <View style={{ marginTop: S.md + 2 }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
          {width > 0 ? (
            <Heatmap habit={habit} values={values} skips={skips} weeks={weeks} cell={CELL} gap={GAP} />
          ) : (
            <View style={{ height: 7 * CELL + 6 * GAP }} />
          )}
        </View>
      ) : null}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  card: { borderRadius: R.card, borderCurve: 'continuous', padding: S.lg, marginBottom: S.md, borderWidth: 2 },
  header: { flexDirection: 'row', alignItems: 'center', gap: S.md },
  meta: { flexDirection: 'row', alignItems: 'center', gap: S.xs, marginTop: 2 },
  check: { alignItems: 'center', justifyContent: 'center', borderWidth: 2 },
});
