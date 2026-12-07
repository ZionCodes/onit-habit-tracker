import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LayoutAnimation, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import ReorderableList, { reorderItems, useIsActive, useReorderableDrag, type ReorderableListReorderEvent } from 'react-native-reorderable-list';

import { Celebration } from '@/components/Celebration';
import { DotMark } from '@/components/DotMark';
import { HabitCard } from '@/components/HabitCard';
import { Button, Card, Chip, IconButton, ProgressBar, T } from '@/components/ui';
import { addDays, formatLong, formatShort, parseDate, WEEKDAYS_SHORT } from '@/lib/date';
import { weekStartOf } from '@/lib/habits';
import { isDoneOn, isDue, type Skips } from '@/lib/stats';
import { useHabitList, useSkipsByHabit, useStore, useValuesByHabit } from '@/lib/store';
import { getSyncError, onSyncStatus, sync } from '@/lib/sync';
import { TEMPLATES } from '@/lib/templates';
import { EASE_IN_OUT, R, S, useTheme, withAlpha } from '@/lib/theme';
import type { Habit } from '@/lib/types';
import { useToday } from '@/lib/useToday';

const NO_VALUES: Record<string, number> = {};
const NO_SKIPS: Skips = {};

const GROUPS = ['Morning', 'Afternoon', 'Evening', 'Any time'] as const;

const DAY_W = 44;


/** Time-of-day section from the habit's earliest reminder; no reminder means any time. */
function groupOf(h: Habit): number {
  const first = [...h.reminders].sort()[0];
  if (!first) return 3;
  const hour = Number(first.slice(0, 2));
  return hour < 12 ? 0 : hour < 17 ? 1 : 2;
}

function DraggableHabit(props: { habit: Habit; values: Record<string, number>; skips: Skips; detailed: boolean; date: string }) {
  const drag = useReorderableDrag();
  const active = useIsActive();
  const onLongPress = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    drag();
  };
  return <HabitCard {...props} onLongPress={onLongPress} dragging={active} />;
}

/** True while the last sync failed because the phone is offline. */
function useOffline() {
  const [error, setError] = useState(getSyncError());
  useEffect(() => {
    const off = onSyncStatus(() => setError(getSyncError()));
    return () => {
      off();
    };
  }, []);
  return !!error && /network|fetch|timed? ?out|internet|connect/i.test(error);
}

export default function Today() {
  const { c } = useTheme();
  const habits = useHabitList();
  const values = useValuesByHabit();
  const skips = useSkipsByHabit();
  const detailed = useStore((s) => s.settings.view) === 'detailed';
  const weekStart = useStore((s) => s.settings.weekStart);
  const reorder = useStore((s) => s.reorder);
  const grouped = !!useStore((s) => s.settings.groupByTime);
  const sinkDone = useStore((s) => s.settings.sinkDone) !== false;
  const offline = useOffline();
  const [refreshing, setRefreshing] = useState(false);
  const today = useToday();
  const [picked, setPicked] = useState<string | null>(null);
  // Picking a day only lasts for the current date; after midnight it falls back to today.
  const date = picked && picked <= today ? picked : today;

  // The calendar week holding the selected day, starting on the user's chosen weekday.
  const weekFirst = weekStartOf(date, weekStart);
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(weekFirst, i)), [weekFirst]);
  const onThisWeek = weekFirst === weekStartOf(today, weekStart);

  // Swipe the strip to move a week; the same weekday is selected, never past today.
  const goWeek = useCallback(
    (dir: -1 | 1) => {
      const next = addDays(date, 7 * dir);
      if (dir === 1 && weekStartOf(next, weekStart) > weekStartOf(today, weekStart)) return;
      Haptics.selectionAsync();
      setPicked(next > today ? today : next);
    },
    [date, today, weekStart],
  );
  const weekSwipe = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetX([-24, 24])
        .failOffsetY([-12, 12])
        .runOnJS(true)
        .onEnd((e) => {
          if (Math.abs(e.translationX) < 40 && Math.abs(e.velocityX) < 400) return;
          goWeek(e.translationX > 0 ? -1 : 1);
        }),
    [goWeek],
  );

  // The selected-day pill slides between days (a transform on one childless view).
  const reduceMotion = useReducedMotion();
  const [weekWidth, setWeekWidth] = useState(0);
  const pillX = useSharedValue(0);
  const dayIndex = days.indexOf(date);
  useEffect(() => {
    if (weekWidth === 0 || dayIndex < 0) return;
    const to = (dayIndex * (weekWidth - DAY_W)) / 6;
    pillX.set(reduceMotion ? to : withTiming(to, { duration: 250, easing: EASE_IN_OUT }));
  }, [dayIndex, weekWidth, reduceMotion, pillX]);
  const pillStyle = useAnimatedStyle(() => ({ transform: [{ translateX: pillX.get() }] }));
  const summary = (d: string) => {
    const dueList = habits.filter((h) => isDue(h, values[h.id] ?? NO_VALUES, d, weekStart, skips[h.id]));
    return { due: dueList.length, done: dueList.filter((h) => isDoneOn(h, values[h.id] ?? NO_VALUES, d, weekStart)).length };
  };
  const { due, done } = summary(date);
  const allDone = due > 0 && done >= due;

  // Celebrate the moment today's last habit is ticked off (not when opening a finished day).
  const [celebrations, setCelebrations] = useState(0);
  const wasAllDone = useRef<boolean | null>(null);
  useEffect(() => {
    if (date !== today) {
      wasAllDone.current = null;
      return;
    }
    if (wasAllDone.current === false && allDone) setCelebrations((n) => n + 1);
    wasAllDone.current = allDone;
  }, [allDone, date, today]);

  // Long-press starts a drag; delay the list's pan so it doesn't fight pull-to-refresh.
  const panGesture = useMemo(() => Gesture.Pan().activateAfterLongPress(400), []);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await sync();
    setRefreshing(false);
  }, []);

  // What's left to do comes first; finished, resting and paused habits settle below it.
  // 0 = due and open, 1 = done, 2 = not due. A stable sort keeps the user's order inside each.
  const rank = useCallback(
    (h: Habit) => {
      const v = values[h.id] ?? NO_VALUES;
      if (!isDue(h, v, date, weekStart, skips[h.id])) return 2;
      return isDoneOn(h, v, date, weekStart) ? 1 : 0;
    },
    [values, skips, date, weekStart],
  );
  const listed = useMemo(() => {
    if (!grouped && !sinkDone) return habits;
    const key = (h: Habit) => (grouped ? groupOf(h) * 3 : 0) + (sinkDone ? rank(h) : 0);
    return [...habits].sort((a, b) => key(a) - key(b));
  }, [habits, grouped, sinkDone, rank]);

  // The list lags the sort by a beat: a ticked check fills where you tapped it, then the card
  // glides to its new place (a native layout animation; Reanimated layout transitions can't
  // reorder this list's cells on Android). New or removed habits apply at once.
  const [order, setOrder] = useState<string[] | null>(null);
  const listedKey = listed.map((h) => h.id).join(',');
  const shown = useMemo(() => {
    if (!order || order.length !== listed.length) return listed;
    const byId = new Map(listed.map((h) => [h.id, h]));
    const out = order.map((id) => byId.get(id));
    return out.every(Boolean) ? (out as Habit[]) : listed;
  }, [order, listed]);
  useEffect(() => {
    const ids = listedKey ? listedKey.split(',') : [];
    const sameSet = order !== null && order.length === ids.length && ids.every((id) => order.includes(id));
    if (sameSet && order.join(',') === listedKey) return;
    const t = setTimeout(
      () => {
        if (sameSet && !reduceMotion) LayoutAnimation.configureNext(LayoutAnimation.create(280, 'easeInEaseOut', 'opacity'));
        setOrder(ids);
      },
      sameSet && !reduceMotion ? 450 : 0,
    );
    return () => clearTimeout(t);
    // `order` is read for comparison only; reacting to it would re-run after every move.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listedKey, reduceMotion]);
  // One section on its own needs no heading.
  const sections = useMemo(() => new Set(habits.map(groupOf)).size, [habits]);
  // With finished habits sinking, only open ones can be dragged, and only among themselves.
  const canDrag = (h: Habit) => !grouped && (!sinkDone || rank(h) === 0);

  const onReorder = ({ from, to }: ReorderableListReorderEvent) => {
    if (!sinkDone) {
      reorder(reorderItems(habits, from, to).map((h) => h.id));
      return;
    }
    // Reorder the open habits, then put them back into the slots open habits held in the
    // saved order, so finished ones keep their place for tomorrow.
    const open = shown.filter((h) => rank(h) === 0);
    const moved = reorderItems(open, from, Math.min(to, open.length - 1));
    let i = 0;
    reorder(habits.map((h) => (rank(h) === 0 ? moved[i++] : h)).map((h) => h.id));
  };

  const newHabit = (template?: string) => router.push({ pathname: '/habit/edit', params: template ? { template } : {} });
  // Within the last week a weekday name is clear; further back it needs the date.
  const title =
    date === today
      ? 'Today'
      : date === addDays(today, -1)
        ? 'Yesterday'
        : date > addDays(today, -7)
          ? formatLong(date).split(',')[0]
          : formatShort(date).split(', ')[1];

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ReorderableList
        data={shown}
        keyExtractor={(h) => h.id}
        onReorder={onReorder}
        panGesture={panGesture}
        // Cards are heavy (a history grid each): keep only those near the screen mounted.
        initialNumToRender={4}
        maxToRenderPerBatch={3}
        windowSize={7}
        shouldUpdateActiveItem
        contentContainerStyle={{ paddingTop: S.md, paddingHorizontal: S.lg, paddingBottom: S.xxl }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.muted} colors={[c.onAccent]} progressBackgroundColor={c.accent} />
        }
        ListHeaderComponent={
          <View>
            <View style={styles.header}>
              <View style={{ flex: 1 }}>
                <View style={styles.dateRow}>
                  <T variant="footnote" muted>
                    {formatLong(date)}
                  </T>
                  {offline ? (
                    <View style={[styles.offline, { backgroundColor: c.cardAlt }]} accessibilityLabel="Offline. Changes will sync later.">
                      <Ionicons name="cloud-offline" size={12} color={c.muted} />
                      <T variant="caption" muted>
                        Offline
                      </T>
                    </View>
                  ) : null}
                </View>
                <T variant="largeTitle" accessibilityRole="header">
                  {title}
                </T>
              </View>
              {date !== today ? (
                <Pressable
                  onPress={() => {
                    Haptics.selectionAsync();
                    setPicked(null);
                  }}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Back to today"
                  style={[styles.todayBtn, { backgroundColor: c.cardAlt }]}
                >
                  <T variant="footnote" weight="semibold">
                    Today
                  </T>
                </Pressable>
              ) : null}
              {habits.length > 0 ? (
                <View style={[styles.addWrap, { backgroundColor: c.accent }]}>
                  <IconButton name="add" size={26} color={c.onAccent} label="New habit" onPress={() => newHabit()} />
                </View>
              ) : null}
            </View>

            {habits.length > 0 ? (
              <>
                <GestureDetector gesture={weekSwipe}>
                <View
                  style={styles.week}
                  onLayout={(e) => setWeekWidth(e.nativeEvent.layout.width)}
                  accessibilityHint={onThisWeek ? 'Swipe right for last week' : 'Swipe left or right to change week'}
                >
                  {weekWidth > 0 ? (
                    <Animated.View pointerEvents="none" style={[styles.dayPill, { backgroundColor: c.accent }, pillStyle]} />
                  ) : null}
                  {days.map((d) => {
                    // Later this week: shown for orientation, but nothing to log yet.
                    const future = d > today;
                    const s = future ? { due: 0, done: 0 } : summary(d);
                    const ratio = s.due ? s.done / s.due : 0;
                    const selected = d === date;
                    const fg = selected ? c.onAccent : undefined;
                    return (
                      <Pressable
                        key={d}
                        disabled={future}
                        onPress={() => {
                          if (d === date) return;
                          Haptics.selectionAsync();
                          setPicked(d);
                        }}
                        accessibilityRole="button"
                        accessibilityLabel={future ? formatLong(d) : `${formatLong(d)}: ${s.done} of ${s.due} done`}
                        accessibilityState={{ selected, disabled: future }}
                        style={[styles.day, selected && weekWidth === 0 && { backgroundColor: c.accent }, future && { opacity: 0.35 }]}
                      >
                        <T variant="caption" color={fg} muted={!selected}>
                          {WEEKDAYS_SHORT[parseDate(d).getDay()]}
                        </T>
                        <T variant="headline" num color={fg} muted={!selected && d !== today}>
                          {parseDate(d).getDate()}
                        </T>
                        <View
                          style={[
                            styles.dayDot,
                            future && { opacity: 0 },
                            {
                              backgroundColor: selected
                                ? withAlpha(c.onAccent, ratio >= 1 ? 1 : ratio > 0 ? 0.45 : 0.18)
                                : ratio >= 1
                                  ? c.accentInk
                                  : ratio > 0
                                    ? withAlpha(c.accentInk, 0.45)
                                    : c.empty,
                            },
                          ]}
                        />
                      </Pressable>
                    );
                  })}
                </View>
                </GestureDetector>

                <Card style={styles.progress}>
                  {due === 0 ? (
                    <View style={styles.progressRow}>
                      <Ionicons name="moon" size={20} color={c.muted} />
                      <T variant="body" muted>
                        Nothing due. Rest up.
                      </T>
                    </View>
                  ) : (
                    <>
                      <View style={styles.progressRow}>
                        {allDone ? <Ionicons name="checkmark-circle" size={22} color={c.accentInk} /> : null}
                        <T variant="title" num>
                          {done}
                          <T variant="body" muted>
                            {' '}
                            of {due} {allDone ? '' : 'done'}
                          </T>
                        </T>
                        {allDone ? (
                          <T variant="body" muted style={{ flex: 1 }}>
                            All done for the day
                          </T>
                        ) : null}
                      </View>
                      <ProgressBar ratio={done / due} color={c.accentInk} height={6} />
                    </>
                  )}
                </Card>
              </>
            ) : null}
          </View>
        }
        renderItem={({ item, index }) => {
          const props = { habit: item, values: values[item.id] ?? NO_VALUES, skips: skips[item.id] ?? NO_SKIPS, detailed, date };
          if (canDrag(item)) return <DraggableHabit {...props} />;
          if (!grouped) return <HabitCard {...props} />;
          if (sections < 2) return <HabitCard {...props} />;
          const g = groupOf(item);
          const first = index === 0 || groupOf(shown[index - 1]) !== g;
          return (
            <View>
              {first ? (
                <T variant="headline" muted accessibilityRole="header" style={styles.groupTitle}>
                  {GROUPS[g]}
                </T>
              ) : null}
              <HabitCard {...props} />
            </View>
          );
        }}
        ListFooterComponent={
          habits.length > 1 ? (
            <T variant="caption" muted style={{ textAlign: 'center', marginTop: S.xs }}>
              {grouped ? 'Grouped by reminder time. To reorder, turn grouping off in Settings.' : 'Long-press a habit and drag to reorder.'}
            </T>
          ) : null
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <DotMark size={96} />
            <T variant="title" style={{ marginTop: S.xl, textAlign: 'center' }}>
              Start your first habit
            </T>
            <T variant="callout" muted style={styles.emptyText}>
              Pick one to start, or make your own. You choose which days it counts.
            </T>
            <View style={styles.templates}>
              {TEMPLATES.map((t) => (
                <Chip key={t.key} label={t.label} selected={false} onPress={() => newHabit(t.key)} />
              ))}
            </View>
            <Button title="New habit" icon="add" onPress={() => newHabit()} style={{ alignSelf: 'stretch' }} />
          </View>
        }
      />
      <Celebration count={celebrations} />
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'flex-end', marginBottom: S.lg, minHeight: 72 },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: S.sm },
  offline: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: S.sm, paddingVertical: 2, borderRadius: R.pill },
  addWrap: { borderRadius: R.pill },
  todayBtn: { borderRadius: R.pill, paddingHorizontal: S.md, minHeight: 36, justifyContent: 'center', marginRight: S.sm, marginBottom: S.xs },
  week: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: S.md },
  day: { alignItems: 'center', gap: 2, paddingVertical: S.sm, width: DAY_W, borderRadius: R.pill },
  dayPill: { position: 'absolute', top: 0, bottom: 0, left: 0, width: DAY_W, borderRadius: R.pill },
  dayDot: { width: 6, height: 6, borderRadius: 3, marginTop: 2 },
  progress: { marginBottom: S.md, gap: S.md },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: S.sm },
  groupTitle: { marginTop: S.sm, marginBottom: S.sm },
  empty: { alignItems: 'center', paddingTop: S.xxl * 2, paddingHorizontal: S.sm },
  emptyText: { textAlign: 'center', marginTop: S.sm, marginBottom: S.xl, maxWidth: 320 },
  templates: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: S.sm, marginBottom: S.xl },
});
