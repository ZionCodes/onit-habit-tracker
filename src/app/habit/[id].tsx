import { Ionicons } from '@expo/vector-icons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { Bars } from '@/components/Bars';
import { CheckButton, openLogSheet, progressText } from '@/components/HabitCard';
import { HabitIcon } from '@/components/HabitIcon';
import { Heatmap, HeatmapLegend } from '@/components/Heatmap';
import { MonthGrid, monthOf } from '@/components/MonthGrid';
import { Card, Chip, IconButton, SectionTitle, Segmented, StatTile, T } from '@/components/ui';
import { formatShort, WEEKDAYS, WEEKDAYS_SHORT } from '@/lib/date';
import { describeSchedule, describeTarget, formatAmount, isScheduledDay } from '@/lib/habits';
import { formatStreakShort, habitStats, isDoneOn, isOver, pauseEnd, periodTotal, type Skips } from '@/lib/stats';
import { ciKey, indexCheckIns, useSkipsByHabit, useStore, useValuesByHabit } from '@/lib/store';
import { font, R, S, useTheme, withAlpha } from '@/lib/theme';
import { showToast } from '@/lib/toast';
import { useToday } from '@/lib/useToday';

const PAUSES = [
  { label: '3 days', days: 3 },
  { label: '1 week', days: 7 },
  { label: '2 weeks', days: 14 },
  { label: '1 month', days: 30 },
];

const NO_VALUES: Record<string, number> = {};
const NO_SKIPS: Skips = {};

/** Note field for one day; saves when you leave the field. Remount per day via `key`. */
function DayNote({ habitId, date }: { habitId: string; date: string }) {
  const { c } = useTheme();
  const saved = useStore((s) => s.checkIns[ciKey(habitId, date)]?.note ?? '');
  const [text, setText] = useState(saved);
  const save = () => {
    if (text.trim() !== saved) useStore.getState().setNote(habitId, date, text.trim());
  };
  return (
    <TextInput
      value={text}
      onChangeText={setText}
      onEndEditing={save}
      onBlur={save}
      placeholder="Add a note for this day"
      placeholderTextColor={c.faint}
      multiline
      maxLength={280}
      style={[styles.note, { backgroundColor: c.cardAlt, color: c.text, ...font.regular }]}
    />
  );
}

export default function HabitDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { c } = useTheme();
  const habit = useStore((s) => s.habits[id]);
  const weekStart = useStore((s) => s.settings.weekStart);
  const checkIns = useStore((s) => s.checkIns);
  const values = useValuesByHabit()[id] ?? NO_VALUES;
  const skips = useSkipsByHabit()[id] ?? NO_SKIPS;
  const date = useToday();
  // null means "today", so the selection follows the date across midnight.
  const [picked, setPicked] = useState<string | null>(null);
  const [view, setView] = useState<'year' | 'month'>('year');
  const selected = picked ?? date;
  const [month, setMonth] = useState(() => monthOf(date));
  const [choosingPause, setChoosingPause] = useState(false);

  const notes = useMemo(
    () =>
      Object.values(checkIns)
        .filter((ci) => ci.habit_id === id && ci.note)
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, 30),
    [checkIns, id],
  );

  // The habit may have been deleted here or from another device.
  if (!habit || habit.deleted) {
    return (
      <T muted style={{ textAlign: 'center', marginTop: 40 }}>
        This habit was deleted.
      </T>
    );
  }

  const stats = habitStats(habit, values, date, weekStart, skips);
  const selectedValue = values[selected];
  const selectedSkipped = !!skips[selected];
  const measurable = habit.type !== 'simple';
  const order = Array.from({ length: 7 }, (_, i) => (weekStart + i) % 7);
  const facts = [
    describeSchedule(habit.schedule, weekStart),
    describeTarget(habit) && (habit.schedule.kind === 'total' ? describeTarget(habit) : `${describeTarget(habit)} a day`),
    habit.archived && 'Archived',
  ].filter(Boolean) as string[];

  const selectedAmount = periodTotal(habit, values, selected, weekStart);
  const pausedUntil = pauseEnd(skips, date);
  let dayStatus = progressText(habit, selectedAmount) ?? (isDoneOn(habit, values, selected, weekStart) ? 'Done' : 'Not done');
  if (isOver(habit, selectedValue)) dayStatus += ', over the limit';
  if (selectedSkipped) dayStatus = selected === date && pausedUntil ? 'Paused' : "Skipped. It doesn't count against your streak.";
  else if (selectedValue === undefined && !isScheduledDay(habit, selected)) dayStatus = 'Rest day';

  const pickDay = (d: string) => {
    setPicked(d);
    setMonth(monthOf(d));
  };

  const pause = (days: number) => {
    setChoosingPause(false);
    useStore.getState().pauseHabit(habit.id, date, days);
    const end = pauseEnd(indexCheckIns(useStore.getState().checkIns).skips[habit.id] ?? {}, date);
    showToast(end ? `Paused until ${formatShort(end)}` : 'Paused', {
      label: 'Undo',
      onPress: () => useStore.getState().resumeHabit(habit.id, date),
    });
  };

  const toggleSkip = () => {
    const store = useStore.getState();
    const previous = store.checkIns[ciKey(habit.id, selected)] ?? null;
    store.setSkipped(habit.id, selected, !selectedSkipped);
    if (!selectedSkipped) {
      showToast(`${formatShort(selected)} skipped`, {
        label: 'Undo',
        onPress: () => useStore.getState().restoreCheckIn(habit.id, selected, previous),
      });
    }
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: habit.name,
          headerRight: () => (
            <IconButton name="create" label="Edit habit" onPress={() => router.push({ pathname: '/habit/edit', params: { id: habit.id } })} />
          ),
        }}
      />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ padding: S.lg, paddingBottom: S.xxl * 2 }}
        style={{ backgroundColor: c.bg }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.title}>
          <HabitIcon habit={habit} size={64} />
          <View style={{ flex: 1, gap: S.sm }}>
            <View style={styles.facts}>
              {facts.map((f) => (
                <View key={f} style={[styles.fact, { backgroundColor: withAlpha(habit.color, 0.16) }]}>
                  <T variant="footnote" weight="semibold">
                    {f}
                  </T>
                </View>
              ))}
            </View>
          </View>
        </View>
        {habit.description ? (
          <T variant="callout" muted style={{ marginBottom: S.lg, lineHeight: 21 }}>
            {habit.description}
          </T>
        ) : null}

        <View style={styles.tiles}>
          <StatTile icon="flame" iconColor={habit.color} label="Current streak" value={formatStreakShort(stats.currentStreak, stats.streakUnit)} />
          <StatTile icon="trophy" iconColor={habit.color} label="Best streak" value={formatStreakShort(stats.bestStreak, stats.streakUnit)} />
        </View>
        <View style={[styles.tiles, { marginTop: S.md }]}>
          <StatTile icon="pie-chart" iconColor={habit.color} label="Completion" value={`${Math.round(stats.rate * 100)}%`} hint={stats.rateLabel} />
          <StatTile
            icon="calendar"
            iconColor={habit.color}
            label={measurable ? 'Total logged' : 'Days done'}
            value={measurable ? formatAmount(stats.totalValue) : String(stats.totalDone)}
            hint={measurable ? habit.unit : 'all time'}
          />
        </View>

        <SectionTitle>History</SectionTitle>
        <Card>
          <View style={{ marginBottom: 14 }}>
            <Segmented
              options={[
                { label: 'Year', value: 'year' },
                { label: 'Month', value: 'month' },
              ]}
              value={view}
              onChange={(v: 'year' | 'month') => setView(v)}
            />
          </View>
          {view === 'year' ? (
            <>
              <Heatmap habit={habit} values={values} skips={skips} weeks={53} cell={13} gap={3} interactive selected={selected} onPressDay={pickDay} />
              <View style={{ alignItems: 'flex-end', marginTop: 10 }}>
                <HeatmapLegend color={habit.color} limit={habit.type !== 'simple' && habit.goal_dir === 'atMost'} />
              </View>
            </>
          ) : (
            <MonthGrid
              habit={habit}
              values={values}
              skips={skips}
              month={month}
              onMonthChange={setMonth}
              selected={selected}
              onPressDay={pickDay}
            />
          )}

          <View style={[styles.dayEditor, { borderTopColor: c.border }]}>
            <View style={{ flex: 1 }}>
              <T variant="headline">{selected === date ? 'Today' : formatShort(selected)}</T>
              <T variant="footnote" num muted color={isOver(habit, selectedValue) ? c.danger : undefined}>
                {dayStatus}
              </T>
            </View>
            {measurable ? <Chip icon="create" label="Log" selected={false} onPress={() => openLogSheet(habit.id, selected)} /> : null}
            <CheckButton habit={habit} date={selected} value={selectedValue} carried={selectedAmount - (selectedValue ?? 0)} size={44} />
          </View>
          <View style={styles.dayActions}>
            {selected === date && pausedUntil ? (
              <Chip icon="play" label="Resume now" selected={false} onPress={() => useStore.getState().resumeHabit(habit.id, date)} />
            ) : (
              <Chip icon={selectedSkipped ? 'arrow-undo' : 'remove-circle'} label={selectedSkipped ? 'Undo skip' : 'Skip this day'} selected={selectedSkipped} onPress={toggleSkip} />
            )}
            {selected === date && !pausedUntil ? (
              <Chip icon="pause" label="Pause" selected={choosingPause} onPress={() => setChoosingPause((v) => !v)} />
            ) : null}
          </View>
          {selected === date && pausedUntil ? (
            <T variant="footnote" muted style={{ marginTop: S.sm }}>
              Paused until {formatShort(pausedUntil)}. Nothing is due and your streak is safe. Reminders are off until then.
            </T>
          ) : null}
          {choosingPause && !pausedUntil && selected === date ? (
            <View style={{ marginTop: S.md, gap: S.sm }}>
              <T variant="footnote" muted>
                Pause for how long? Paused days work like skipped days.
              </T>
              <View style={styles.dayActions}>
                {PAUSES.map((p) => (
                  <Chip key={p.days} label={p.label} spokenLabel={`Pause for ${p.label}`} selected={false} onPress={() => pause(p.days)} />
                ))}
              </View>
            </View>
          ) : null}
          <DayNote key={`${habit.id}-${selected}`} habitId={habit.id} date={selected} />
          <T variant="caption" muted style={{ marginTop: S.sm }}>
            Tap a day to log it, skip it or add a note. Skipped days never break your streak.
          </T>
        </Card>

        {notes.length > 0 ? (
          <>
            <SectionTitle>Notes</SectionTitle>
            <Card style={{ padding: 0, overflow: 'hidden' }}>
              {notes.map((n, i) => (
                <Pressable
                  key={n.date}
                  onPress={() => pickDay(n.date)}
                  style={({ pressed }) => [
                    styles.noteRow,
                    i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border },
                    pressed && { backgroundColor: c.cardAlt },
                  ]}
                >
                  <T variant="caption" muted>
                    {n.date === date ? 'Today' : formatShort(n.date)}
                  </T>
                  <T variant="callout" style={{ lineHeight: 21 }}>
                    {n.note}
                  </T>
                </Pressable>
              ))}
            </Card>
          </>
        ) : null}

        <SectionTitle>Best days</SectionTitle>
        <Card>
          <Bars
            data={order.map((wd) => ({ label: WEEKDAYS_SHORT[wd], value: stats.byWeekday[wd], highlight: wd === stats.bestWeekday }))}
            color={habit.color}
          />
          <T variant="footnote" muted style={{ marginTop: S.md }}>
            {stats.bestWeekday !== null ? `You're most consistent on ${WEEKDAYS[stats.bestWeekday]}s.` : 'Check in a few times to see your best day.'}
          </T>
        </Card>

        {habit.reminders.length > 0 ? (
          <>
            <SectionTitle>Reminders</SectionTitle>
            <View style={styles.facts}>
              {[...habit.reminders].sort().map((r) => (
                <View key={r} style={[styles.fact, { backgroundColor: c.card }]}>
                  <Ionicons name="alarm" size={14} color={c.muted} />
                  <T variant="footnote" weight="semibold" num>
                    {r}
                  </T>
                </View>
              ))}
            </View>
          </>
        ) : null}
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  title: { flexDirection: 'row', alignItems: 'center', gap: S.lg, marginBottom: S.lg },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: S.sm },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: S.md, paddingVertical: 6, borderRadius: R.pill },
  tiles: { flexDirection: 'row', gap: S.md },
  dayEditor: { flexDirection: 'row', alignItems: 'center', gap: S.sm, marginTop: S.lg, paddingTop: S.lg, borderTopWidth: StyleSheet.hairlineWidth },
  dayActions: { flexDirection: 'row', flexWrap: 'wrap', gap: S.sm, marginTop: S.md },
  note: { marginTop: S.md, borderRadius: R.input, paddingHorizontal: 14, paddingVertical: S.md, minHeight: 52, fontSize: 15, textAlignVertical: 'top' },
  noteRow: { paddingVertical: S.md, paddingHorizontal: S.lg, gap: 4 },
});
