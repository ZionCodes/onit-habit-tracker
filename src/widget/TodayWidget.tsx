import { FlexWidget, ListWidget, TextWidget } from 'react-native-android-widget';

import { today } from '@/lib/date';
import { formatAmount } from '@/lib/habits';
import { isDoneOn, isDue, isOver, periodTotal } from '@/lib/stats';
import { indexCheckIns, useStore } from '@/lib/store';
import { paletteFor } from '@/lib/theme';
import type { Habit } from '@/lib/types';

export type Hex = `#${string}`;

// The app's colour scheme, flattened for widgets (widgets can't use the app's hooks).
export type WidgetTheme = Record<'bg' | 'text' | 'muted' | 'ring' | 'accent' | 'onAccent' | 'danger', Hex>;

export function widgetTheme(mode: 'dark' | 'light'): WidgetTheme {
  const c = paletteFor(useStore.getState().settings.palette)[mode];
  // The ink accent: the ring and highlights sit on the card, so light themes need the darker one.
  return { bg: c.card, text: c.text, muted: c.muted, ring: c.border, accent: c.accentInk, onAccent: c.onAccent, danger: c.danger } as WidgetTheme;
}

export interface WidgetRow {
  habit: Habit;
  value: number | undefined;
  /** The day's amount, or the week's/month's total so far for totals. */
  amount: number;
  done: boolean;
  over: boolean;
}

/** Habits due today, in the user's order, with today's values. Reads the store directly. */
export function todayRows(): { rows: WidgetRow[]; done: number } {
  const s = useStore.getState();
  const { values, skips } = indexCheckIns(s.checkIns);
  const date = today();
  const rows = Object.values(s.habits)
    .filter((h) => !h.deleted && !h.archived)
    .sort((a, b) => a.sort_order - b.sort_order)
    .filter((h) => isDue(h, values[h.id] ?? {}, date, s.settings.weekStart, skips[h.id]))
    .map((habit) => {
      const hv = values[habit.id] ?? {};
      const value = hv[date];
      const weekStart = s.settings.weekStart;
      return { habit, value, amount: periodTotal(habit, hv, date, weekStart), done: isDoneOn(habit, hv, date, weekStart), over: isOver(habit, value) };
    });
  return { rows, done: rows.filter((r) => r.done).length };
}

function Row({ row, t }: { row: WidgetRow; t: WidgetTheme }) {
  const { habit, amount, done, over } = row;
  const measurable = habit.type !== 'simple';
  const fill = (over ? t.danger : habit.color) as Hex;
  const progress = measurable ? `${formatAmount(amount)}/${formatAmount(habit.target)}` : '';
  return (
    <FlexWidget
      clickAction="TOGGLE"
      clickActionData={{ habitId: habit.id }}
      accessibilityLabel={`${habit.name}: ${done ? 'done' : 'not done'}`}
      style={{ flexDirection: 'row', alignItems: 'center', width: 'match_parent', paddingVertical: 6 }}
    >
      {habit.emoji && !habit.emoji.startsWith('ion:') ? (
        <TextWidget text={habit.emoji} style={{ fontSize: 18, marginRight: 10 }} />
      ) : (
        // Widgets can't draw the app's icon font; icon habits show their colour as a dot.
        <FlexWidget style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: habit.color as Hex, marginRight: 14, marginLeft: 3 }} />
      )}
      <FlexWidget style={{ flex: 1, flexDirection: 'column' }}>
        <TextWidget text={habit.name} maxLines={1} truncate="END" style={{ fontSize: 15, color: t.text as Hex, fontWeight: '600' }} />
        {progress ? <TextWidget text={`${progress} ${habit.unit}`.trim()} style={{ fontSize: 12, color: t.muted as Hex }} /> : null}
      </FlexWidget>
      <FlexWidget
        style={{
          width: 34,
          height: 34,
          borderRadius: 17,
          borderWidth: 2,
          borderColor: (done || over ? fill : `${habit.color}8C`) as Hex,
          backgroundColor: (done || over ? fill : '#00000000') as Hex,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <TextWidget
          text={over ? '!' : done || !measurable ? '✓' : '+'}
          style={{ fontSize: 16, fontWeight: 'bold', color: (done || over ? t.onAccent : habit.color) as Hex }}
        />
      </FlexWidget>
    </FlexWidget>
  );
}

function Body({ mode }: { mode: 'dark' | 'light' }) {
  const t = widgetTheme(mode);
  const signedIn = !!useStore.getState().userId;
  const { rows, done } = todayRows();
  return (
    <FlexWidget
      style={{ height: 'match_parent', width: 'match_parent', backgroundColor: t.bg as Hex, borderRadius: 24, padding: 14, flexDirection: 'column' }}
    >
      <FlexWidget
        clickAction="OPEN_APP"
        style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: 'match_parent', marginBottom: 6 }}
      >
        <TextWidget text="Today" style={{ fontSize: 20, fontWeight: '800', color: t.text as Hex }} />
        <TextWidget
          text={rows.length ? (done === rows.length ? 'All done' : `${done} of ${rows.length}`) : ''}
          style={{ fontSize: 13, fontWeight: '600', color: t.muted as Hex }}
        />
      </FlexWidget>
      {!signedIn ? (
        <TextWidget clickAction="OPEN_APP" text="Open the app to sign in" style={{ fontSize: 14, color: t.muted as Hex }} />
      ) : rows.length === 0 ? (
        <TextWidget clickAction="OPEN_APP" text="Nothing due today." style={{ fontSize: 14, color: t.muted as Hex }} />
      ) : (
        <ListWidget style={{ height: 'match_parent', width: 'match_parent' }}>
          {rows.map((row) => (
            <Row key={row.habit.id} row={row} t={t} />
          ))}
        </ListWidget>
      )}
    </FlexWidget>
  );
}

export function TodayWidget() {
  return { light: <Body mode="light" />, dark: <Body mode="dark" /> };
}
