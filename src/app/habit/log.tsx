import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HabitIcon } from '@/components/HabitIcon';
import { Button, Chip, T } from '@/components/ui';
import { formatShort, today } from '@/lib/date';
import { formatAmount, periodWord } from '@/lib/habits';
import { ciKey, useStore } from '@/lib/store';
import { displayFont, R, S, useTheme } from '@/lib/theme';

/** Form sheet: type an exact amount for a measurable habit on one day. */
export default function LogAmount() {
  const { id, date: dateParam } = useLocalSearchParams<{ id: string; date?: string }>();
  const date = dateParam ?? today();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const habit = useStore((s) => s.habits[id]);
  const entry = useStore((s) => s.checkIns[ciKey(id, date)]);
  const value = entry && (entry.logged ?? entry.value > 0) && !entry.skipped ? entry.value : undefined;
  const [text, setText] = useState(value !== undefined ? String(value) : '');

  if (!habit) {
    return (
      <View style={[styles.sheet, { paddingBottom: insets.bottom + S.lg }]}>
        <T variant="body" muted>
          This habit was deleted.
        </T>
      </View>
    );
  }

  const limit = habit.goal_dir === 'atMost';
  const num = Number(text.replace(',', '.')) || 0;
  const bump = (delta: number) => setText(String(Math.max(0, Math.round((num + delta) * 100) / 100)));
  const close = () => router.back();
  const save = () => {
    useStore.getState().setValue(habit.id, date, num);
    close();
  };

  return (
    <View style={[styles.sheet, { paddingBottom: insets.bottom + S.lg }]}>
      <View style={styles.head}>
        <HabitIcon habit={habit} size={40} />
        <View style={{ flex: 1 }}>
          <T variant="headline" numberOfLines={1}>
            {habit.name}
          </T>
          <T variant="footnote" muted num>
            {date === today() ? 'Today' : formatShort(date)}, {limit ? 'limit' : 'target'} {formatAmount(habit.target)} {habit.unit}
            {habit.schedule.kind === 'total' ? ` a ${periodWord(habit.schedule.period)}` : ''}
          </T>
        </View>
      </View>

      <View style={styles.inputRow}>
        <TextInput
          value={text}
          onChangeText={setText}
          keyboardType="decimal-pad"
          autoFocus
          selectTextOnFocus
          placeholder="0"
          placeholderTextColor={c.faint}
          accessibilityLabel={`Amount in ${habit.unit || 'units'}`}
          returnKeyType="done"
          onSubmitEditing={save}
          style={[styles.input, { color: c.text, ...displayFont.bold, letterSpacing: -1 }]}
        />
        {habit.unit ? (
          <T variant="title" muted style={styles.unit}>
            {habit.unit}
          </T>
        ) : null}
      </View>

      <View style={styles.chips}>
        <Chip icon="remove" label={formatAmount(habit.step)} spokenLabel={`Subtract ${formatAmount(habit.step)}`} selected={false} onPress={() => bump(-habit.step)} />
        <Chip icon="add" label={formatAmount(habit.step)} spokenLabel={`Add ${formatAmount(habit.step)}`} selected={false} onPress={() => bump(habit.step)} />
        {limit ? (
          <Chip label="Set to 0" selected={false} onPress={() => setText('0')} />
        ) : (
          <Chip label="Set to target" selected={false} onPress={() => setText(String(habit.target))} />
        )}
      </View>

      <Button title="Save" onPress={save} />
      {value !== undefined ? (
        <Button
          title="Clear this entry"
          variant="secondary"
          onPress={() => {
            useStore.getState().clearDay(habit.id, date);
            close();
          }}
          style={{ marginTop: S.sm }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { paddingHorizontal: S.xl, paddingTop: S.xl },
  head: { flexDirection: 'row', alignItems: 'center', gap: S.md },
  // Android can't baseline-align a TextInput, so the unit sits on the bottom edge instead.
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: S.sm, marginVertical: S.xl },
  input: { fontSize: 56, minWidth: 48, textAlign: 'center', paddingVertical: 0, borderRadius: R.input, fontVariant: ['tabular-nums'] },
  unit: { marginBottom: 12 },
  chips: { flexDirection: 'row', gap: S.sm, justifyContent: 'center', marginBottom: S.xl },
});
