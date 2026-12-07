import { memo, useEffect, useRef } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { T } from './ui';
import { addDays, MONTHS_SHORT, parseDate, today, weekday, WEEKDAYS_SHORT } from '@/lib/date';
import { isScheduledDay } from '@/lib/habits';
import { isOver, LEVEL_ALPHA, level, type Skips } from '@/lib/stats';
import { useStore } from '@/lib/store';
import { useTheme, withAlpha } from '@/lib/theme';
import type { Habit } from '@/lib/types';

const NO_SKIPS: Skips = {};

interface Props {
  habit: Habit;
  values: Record<string, number>;
  skips?: Skips;
  weeks: number;
  cell?: number;
  gap?: number;
  /** Full-history mode: scrollable, month + weekday labels, tappable days. */
  interactive?: boolean;
  selected?: string;
  onPressDay?: (date: string) => void;
}

/**
 * One column per week, today in the last column. Each day is a dot that lights up in the
 * habit's colour; rest days (not on the schedule) shrink to a small mark, skipped days
 * show as a hollow grey ring, and days over a limit as a hollow red ring (a shape, so it
 * reads even when the habit itself is red).
 */
export const Heatmap = memo(function Heatmap({
  habit,
  values,
  skips = NO_SKIPS,
  weeks,
  cell = 10,
  gap = 3,
  interactive,
  selected,
  onPressDay,
}: Props) {
  const { c } = useTheme();
  const weekStart = useStore((s) => s.settings.weekStart);
  const scrollRef = useRef<ScrollView>(null);
  const now = today();
  const lastColStart = addDays(now, -((weekday(now) - weekStart + 7) % 7));
  const firstColStart = addDays(lastColStart, -7 * (weeks - 1));
  const pitch = cell + gap;


  const columns = [];
  const monthLabels: { col: number; label: string }[] = [];
  for (let w = 0; w < weeks; w++) {
    const colStart = addDays(firstColStart, 7 * w);
    if (interactive) {
      const m = parseDate(colStart).getMonth();
      const prevM = w === 0 ? -1 : parseDate(addDays(colStart, -7)).getMonth();
      const lastLabel = monthLabels[monthLabels.length - 1];
      // A label needs about three columns; one starting in the last two would be cut off.
      if (m !== prevM && (!lastLabel || w - lastLabel.col >= 3) && w <= weeks - 3) monthLabels.push({ col: w, label: MONTHS_SHORT[m] });
    }
    const cells = [];
    for (let r = 0; r < 7; r++) {
      const date = addDays(colStart, r);
      const future = date > now;
      const l = level(habit, values[date]);
      const skipped = !!skips[date];
      const over = isOver(habit, values[date]);
      const rest = l === 0 && !skipped && !over && !isScheduledDay(habit, date);
      const dot = rest ? Math.max(3, Math.round(cell * 0.36)) : cell;
      const ring = !future && (skipped || over);
      // One view per day: a smaller rest-day dot is centred with margins instead of a wrapper.
      const inset = (cell - dot) / 2;
      const dotStyle = {
        width: dot,
        height: dot,
        borderRadius: dot / 2,
        marginVertical: inset,
        marginHorizontal: inset,
        marginBottom: inset + (r < 6 ? gap : 0),
        backgroundColor: future || ring ? 'transparent' : l === 0 ? c.empty : withAlpha(habit.color, LEVEL_ALPHA[l]),
        borderWidth: ring ? (over ? 2 : 1.5) : 0,
        borderColor: over ? c.danger : c.faint,
      };
      if (interactive && !future) {
        const slot = {
          width: cell,
          height: cell,
          marginBottom: r < 6 ? gap : 0,
          alignItems: 'center' as const,
          justifyContent: 'center' as const,
          borderRadius: cell / 2,
          borderWidth: date === selected ? 2 : 0,
          borderColor: c.text,
        };
        cells.push(
          <Pressable key={r} onPress={() => onPressDay?.(date)} hitSlop={1} style={slot} accessibilityLabel={date}>
            <View style={{ ...dotStyle, marginVertical: 0, marginHorizontal: 0, marginBottom: 0 }} />
          </Pressable>,
        );
      } else {
        cells.push(<View key={r} style={dotStyle} />);
      }
    }
    columns.push(
      <View key={w} style={{ marginRight: w < weeks - 1 ? gap : 0 }}>
        {cells}
      </View>,
    );
  }

  useEffect(() => {
    if (interactive) scrollRef.current?.scrollToEnd({ animated: false });
  }, [interactive, weeks]);

  if (!interactive) return <View style={{ flexDirection: 'row' }}>{columns}</View>;

  // Label the Monday, Wednesday and Friday rows, whichever day the week starts on.
  const dayLabels = [1, 3, 5].map((d) => ({ r: (d - weekStart + 7) % 7, label: WEEKDAYS_SHORT[d] }));
  return (
    <View style={{ flexDirection: 'row' }}>
      <View style={{ marginTop: 18, marginRight: 6, width: 12 }}>
        {dayLabels.map(({ r, label }) => (
          <T key={r} size={10} muted style={{ position: 'absolute', top: r * pitch, lineHeight: cell }}>
            {label}
          </T>
        ))}
      </View>
      <ScrollView
        ref={scrollRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: false })}
      >
        <View>
          <View style={{ height: 18 }}>
            {monthLabels.map(({ col, label }) => (
              <T key={col} size={10} muted style={{ position: 'absolute', left: col * pitch }}>
                {label}
              </T>
            ))}
          </View>
          <View style={{ flexDirection: 'row' }}>{columns}</View>
        </View>
      </ScrollView>
    </View>
  );
});

export function HeatmapLegend({ color, limit }: { color: string; /** A habit with a limit: explain the over-limit ring instead. */ limit?: boolean }) {
  const { c } = useTheme();
  if (limit) {
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color }} />
        <T size={10} muted style={{ marginRight: 8 }}>
          Under the limit
        </T>
        <View style={{ width: 10, height: 10, borderRadius: 5, borderWidth: 2, borderColor: c.danger }} />
        <T size={10} muted>
          Over
        </T>
      </View>
    );
  }
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
      <T size={10} muted style={{ marginRight: 3 }}>
        Less
      </T>
      {LEVEL_ALPHA.map((a, i) => (
        <View
          key={i}
          style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: i === 0 ? c.empty : withAlpha(color, a) }}
        />
      ))}
      <T size={10} muted style={{ marginLeft: 3 }}>
        More
      </T>
    </View>
  );
}
