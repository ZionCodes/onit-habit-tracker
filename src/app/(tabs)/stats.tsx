import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Bars } from '@/components/Bars';
import { DotMark } from '@/components/DotMark';
import { HabitIcon } from '@/components/HabitIcon';
import { Button, Card, Group, ProgressBar, SectionTitle, StatTile, T } from '@/components/ui';
import { addDays, parseDate, toDateStr, WEEKDAYS_SHORT } from '@/lib/date';
import { completionBetween, formatStreak, formatStreakShort, habitStats, isDoneOn, isDue, streakDays } from '@/lib/stats';
import { useHabitList, useSkipsByHabit, useStore, useValuesByHabit } from '@/lib/store';
import { R, S, useTheme, withAlpha } from '@/lib/theme';
import type { Habit } from '@/lib/types';
import { useToday } from '@/lib/useToday';

export default function Stats() {
  const { c } = useTheme();
  const habits = useHabitList();
  const values = useValuesByHabit();
  const skips = useSkipsByHabit();
  const date = useToday();
  const weekStart = useStore((s) => s.settings.weekStart);

  const data = useMemo(() => {
    const NONE: Record<string, number> = {};
    const perHabit = habits.map((h) => ({ habit: h, stats: habitStats(h, values[h.id], date, weekStart, skips[h.id]) }));
    const dueToday = habits.filter((h) => isDue(h, values[h.id] ?? NONE, date, weekStart, skips[h.id]));
    const doneToday = dueToday.filter((h) => isDoneOn(h, values[h.id] ?? NONE, date, weekStart)).length;
    const last7 = Array.from({ length: 7 }, (_, i) => {
      const d = addDays(date, i - 6);
      // Only count habits that existed and were due that day.
      const eligible = habits.filter(
        (h) => (toDateStr(new Date(h.created_at)) <= d || values[h.id]?.[d]) && isDue(h, values[h.id] ?? NONE, d, weekStart, skips[h.id]),
      );
      const done = eligible.filter((h) => isDoneOn(h, values[h.id] ?? NONE, d, weekStart)).length;
      return { date: d, rate: eligible.length ? done / eligible.length : 0 };
    });
    const weekRate = last7.reduce((a, b) => a + b.rate, 0) / 7;
    const topStreak = perHabit.reduce<(typeof perHabit)[number] | null>(
      (best, x) =>
        !best || streakDays(x.stats.currentStreak, x.stats.streakUnit) > streakDays(best.stats.currentStreak, best.stats.streakUnit) ? x : best,
      null,
    );
    const totalCheckIns = perHabit.reduce((a, x) => a + x.stats.totalDone, 0);

    // This month so far against all of last month.
    const monthStart = `${date.slice(0, 7)}-01`;
    const lastEnd = addDays(monthStart, -1);
    const lastStart = `${lastEnd.slice(0, 7)}-01`;
    const trend = habits.map((h) => ({
      habit: h,
      now: completionBetween(h, values[h.id], skips[h.id], monthStart, date, weekStart, date),
      before: completionBetween(h, values[h.id], skips[h.id], lastStart, lastEnd, weekStart),
    }));
    const sum = (k: 'now' | 'before') => trend.reduce((a, t) => ({ due: a.due + t[k].due, done: a.done + t[k].done }), { due: 0, done: 0 });
    const monthNow = sum('now');
    const monthBefore = sum('before');
    // Per-habit change in points, only where both months have enough days to compare.
    const changes = trend
      .filter((t) => t.now.due >= 3 && t.before.due >= 7)
      .map((t) => ({ habit: t.habit, delta: Math.round((t.now.done / t.now.due - t.before.done / t.before.due) * 100) }))
      .sort((a, b) => b.delta - a.delta);
    const month: Trend = {
      now: monthNow.due ? monthNow.done / monthNow.due : null,
      before: monthBefore.due ? monthBefore.done / monthBefore.due : null,
      best: changes[0] && changes[0].delta > 0 ? changes[0] : null,
      worst: changes.length > 1 && changes[changes.length - 1].delta < 0 ? changes[changes.length - 1] : null,
    };
    return { perHabit, doneToday, dueToday: dueToday.length, last7, weekRate, topStreak, totalCheckIns, month };
  }, [habits, values, skips, date, weekStart]);

  if (!habits.length) {
    return (
      <View style={[styles.empty, { backgroundColor: c.bg }]}>
        <DotMark size={80} />
        <T variant="title" style={{ marginTop: S.xl, textAlign: 'center' }}>
          No stats yet
        </T>
        <T variant="callout" muted style={styles.emptyText}>
          Stats appear after your first check-in. Add a habit to get started.
        </T>
        <Button title="New habit" icon="add" onPress={() => router.push('/habit/edit')} />
      </View>
    );
  }

  const top = data.topStreak;
  return (
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={{ paddingTop: S.md, paddingHorizontal: S.lg, paddingBottom: S.xxl }}>
      <T variant="largeTitle" accessibilityRole="header" style={{ marginBottom: S.lg }}>
        Stats
      </T>

      <View style={styles.tiles}>
        <StatTile icon="checkmark-circle" iconColor={c.accentInk} label="Done today" value={`${data.doneToday}/${data.dueToday}`} />
        <StatTile icon="pie-chart" iconColor={c.accentInk} label="Last 7 days" value={`${Math.round(data.weekRate * 100)}%`} hint="completion" />
      </View>
      <View style={[styles.tiles, { marginTop: S.md }]}>
        <StatTile
          icon="flame"
          iconColor={c.accentInk}
          label="Top streak"
          value={top ? formatStreak(top.stats.currentStreak, top.stats.streakUnit) : '0 days'}
          hint={top && top.stats.currentStreak > 0 ? top.habit.name : undefined}
        />
        <StatTile icon="calendar" iconColor={c.accentInk} label="Check-ins" value={String(data.totalCheckIns)} hint="all time" />
      </View>

      <SectionTitle>Last 7 days</SectionTitle>
      <Card>
        <Bars
          data={data.last7.map((d) => ({
            label: WEEKDAYS_SHORT[parseDate(d.date).getDay()],
            value: Math.round(d.rate * 100),
            highlight: d.date === date,
          }))}
          max={100}
          color={c.accentInk}
          format={(v) => `${v}%`}
        />
      </Card>

      {data.month.now !== null ? <MonthTrend month={data.month} /> : null}

      <SectionTitle>Your habits</SectionTitle>
      <Group>
        {data.perHabit.map(({ habit, stats }, i) => (
          <Pressable
            key={habit.id}
            onPress={() => router.push({ pathname: '/habit/[id]', params: { id: habit.id } })}
            accessibilityRole="button"
            accessibilityLabel={`${habit.name}, ${formatStreak(stats.currentStreak, stats.streakUnit)} streak, ${Math.round(stats.rate * 100)} percent`}
            style={({ pressed }) => [styles.habitRow, pressed && { backgroundColor: c.cardAlt }]}
          >
            <HabitIcon habit={habit} size={36} />
            <View
              style={[
                styles.habitBody,
                i < data.perHabit.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.border },
              ]}
            >
              <View style={styles.habitHead}>
                <T variant="body" numberOfLines={1} style={{ flex: 1 }}>
                  {habit.name}
                </T>
                <Ionicons name="flame" size={14} color={habit.color} />
                <T variant="footnote" muted num>
                  {formatStreakShort(stats.currentStreak, stats.streakUnit)}
                </T>
                <T variant="footnote" weight="semibold" num style={styles.rate}>
                  {Math.round(stats.rate * 100)}%
                </T>
              </View>
              <ProgressBar ratio={stats.rate} color={habit.color} height={4} />
            </View>
          </Pressable>
        ))}
      </Group>
    </ScrollView>
  );
}

interface Trend {
  now: number | null;
  before: number | null;
  best: { habit: Habit; delta: number } | null;
  worst: { habit: Habit; delta: number } | null;
}

/** This month's completion against last month's, with the habits that moved most. */
function MonthTrend({ month }: { month: Trend }) {
  const { c } = useTheme();
  const pct = (r: number) => `${Math.round(r * 100)}%`;
  const delta = month.now !== null && month.before !== null ? Math.round((month.now - month.before) * 100) : null;
  const up = delta !== null && delta > 0;
  const down = delta !== null && delta < 0;
  return (
    <>
      <SectionTitle>This month</SectionTitle>
      <Card style={{ gap: S.md }}>
        <View style={styles.trendHead}>
          <T variant="largeTitle" num>
            {pct(month.now ?? 0)}
          </T>
          {delta !== null ? (
            <View
              style={[styles.delta, { backgroundColor: up ? withAlpha(c.accent, 0.18) : c.cardAlt }]}
              accessibilityLabel={delta === 0 ? 'Same as last month' : `${up ? 'Up' : 'Down'} ${Math.abs(delta)} points on last month`}
            >
              <Ionicons name={up ? 'arrow-up' : down ? 'arrow-down' : 'remove'} size={14} color={up ? c.text : c.muted} />
              <T variant="footnote" weight="semibold" num color={up ? c.text : c.muted}>
                {delta === 0 ? 'Same' : `${Math.abs(delta)} pts`}
              </T>
            </View>
          ) : null}
        </View>
        <T variant="footnote" muted>
          {month.before !== null ? `Of due days done so far this month. Last month: ${pct(month.before)}.` : 'Of due days done so far this month.'}
        </T>
        {month.best ? <TrendRow habit={month.best.habit} delta={month.best.delta} label="Most improved" /> : null}
        {month.worst ? <TrendRow habit={month.worst.habit} delta={month.worst.delta} label="Slipping" /> : null}
      </Card>
    </>
  );
}

function TrendRow({ habit, delta, label }: { habit: Habit; delta: number; label: string }) {
  const { c } = useTheme();
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/habit/[id]', params: { id: habit.id } })}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${habit.name}, ${delta > 0 ? 'up' : 'down'} ${Math.abs(delta)} points`}
      style={styles.trendRow}
    >
      <HabitIcon habit={habit} size={32} />
      <View style={{ flex: 1 }}>
        <T variant="caption" muted>
          {label}
        </T>
        <T variant="callout" numberOfLines={1}>
          {habit.name}
        </T>
      </View>
      <T variant="footnote" weight="semibold" num color={delta > 0 ? c.text : c.muted}>
        {`${delta > 0 ? '+' : '−'}${Math.abs(delta)} pts`}
      </T>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  trendHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  delta: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: S.md, paddingVertical: 6, borderRadius: R.pill },
  trendRow: { flexDirection: 'row', alignItems: 'center', gap: S.md },
  tiles: { flexDirection: 'row', gap: S.md },
  habitRow: { flexDirection: 'row', alignItems: 'center', gap: S.md, paddingLeft: S.lg },
  habitBody: { flex: 1, gap: S.sm, paddingVertical: S.md + 2, paddingRight: S.lg },
  habitHead: { flexDirection: 'row', alignItems: 'center', gap: S.xs },
  rate: { minWidth: 40, textAlign: 'right' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: S.xxl },
  emptyText: { marginTop: S.sm, marginBottom: S.xl, textAlign: 'center', maxWidth: 300 },
});
