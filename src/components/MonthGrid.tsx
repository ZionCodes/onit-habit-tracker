import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';

import { IconButton, T } from './ui';
import { addDays, MONTHS_SHORT, parseDate, toDateStr, today, WEEKDAYS_SHORT } from '@/lib/date';
import { isScheduledDay } from '@/lib/habits';
import { isOver, LEVEL_ALPHA, level, type Skips } from '@/lib/stats';
import { useStore } from '@/lib/store';
import { useTheme, withAlpha } from '@/lib/theme';
import type { Habit } from '@/lib/types';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "YYYY-MM-01" of the month containing `date`, shifted by `delta` months. */
export function monthOf(date: string, delta = 0): string {
  const d = parseDate(date);
  return toDateStr(new Date(d.getFullYear(), d.getMonth() + delta, 1));
}

/** Calendar month of one habit: each day is a numbered circle filled by progress. */
export function MonthGrid({
  habit,
  values,
  skips,
  month,
  onMonthChange,
  selected,
  onPressDay,
}: {
  habit: Habit;
  values: Record<string, number>;
  skips: Skips;
  month: string;
  onMonthChange: (month: string) => void;
  selected: string;
  onPressDay: (date: string) => void;
}) {
  const { c } = useTheme();
  const weekStart = useStore((s) => s.settings.weekStart);
  const now = today();
  const first = parseDate(month);
  const lead = (first.getDay() - weekStart + 7) % 7;
  const daysInMonth = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const cells: (string | null)[] = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => addDays(month, i)),
  ];
  while (cells.length % 7) cells.push(null);
  const canGoForward = monthOf(month, 1) <= now;

  return (
    <View>
      <View style={styles.header}>
        <IconButton name="chevron-back" label="Previous month" onPress={() => onMonthChange(monthOf(month, -1))} />
        <T variant="headline">
          {MONTHS[first.getMonth()]} {first.getFullYear()}
        </T>
        {canGoForward ? (
          <IconButton name="chevron-forward" label="Next month" onPress={() => onMonthChange(monthOf(month, 1))} />
        ) : (
          <View style={{ width: 34 }} />
        )}
      </View>
      <View style={styles.row}>
        {Array.from({ length: 7 }, (_, i) => (
          <T key={i} size={12} muted style={styles.weekday}>
            {WEEKDAYS_SHORT[(weekStart + i) % 7]}
          </T>
        ))}
      </View>
      {Array.from({ length: cells.length / 7 }, (_, w) => (
        <View key={w} style={styles.row}>
          {cells.slice(w * 7, w * 7 + 7).map((date, i) => {
            if (!date) return <View key={i} style={styles.cell} />;
            const v = values[date];
            const l = level(habit, v);
            const over = isOver(habit, v);
            const skipped = !!skips[date];
            const future = date > now;
            const rest = !isScheduledDay(habit, date);
            // Over a limit: a red ring and red number rather than a fill, so it reads on a red habit.
            const fill = over ? 'transparent' : l > 0 ? withAlpha(habit.color, LEVEL_ALPHA[l]) : 'transparent';
            const label = `${MONTHS_SHORT[parseDate(date).getMonth()]} ${parseDate(date).getDate()}`;
            return (
              <Pressable
                key={date}
                disabled={future}
                onPress={() => onPressDay(date)}
                accessibilityLabel={label}
                accessibilityState={{ selected: date === selected }}
                style={styles.cell}
              >
                <View
                  style={[
                    styles.day,
                    {
                      backgroundColor: fill,
                      borderColor: date === selected ? c.text : over ? c.danger : skipped ? c.faint : date === now ? habit.color : 'transparent',
                      borderStyle: skipped && date !== selected ? 'dashed' : 'solid',
                    },
                  ]}
                >
                  <T
                    size={14}
                    weight={l === 4 || over ? 'bold' : 'medium'}
                    color={over ? c.danger : l === 4 ? c.onAccent : future || (rest && l === 0) ? c.faint : c.text}
                  >
                    {parseDate(date).getDate()}
                  </T>
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
      <View style={styles.legend}>
        <Ionicons name="ellipse-outline" size={12} color={c.faint} />
        <T size={12} muted>
          Dashed ring = skipped. Faded number = rest day.
        </T>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  row: { flexDirection: 'row' },
  weekday: { flex: 1, textAlign: 'center', marginBottom: 6 },
  cell: { flex: 1, alignItems: 'center', paddingVertical: 3 },
  day: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', borderWidth: 2 },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
});
