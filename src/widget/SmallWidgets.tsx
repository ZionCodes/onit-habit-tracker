// The two 2x2 widgets: today's progress ring, and a single habit with a big tick button.
import { FlexWidget, OverlapWidget, SvgWidget, TextWidget } from 'react-native-android-widget';

import { today } from '@/lib/date';
import { formatAmount, periodWord } from '@/lib/habits';
import { isDoneOn, isOver, periodTotal } from '@/lib/stats';
import { indexCheckIns, useStore } from '@/lib/store';
import { todayRows, widgetTheme, type Hex, type WidgetTheme } from './TodayWidget';

const RING = 96;
const STROKE = 10;

function ring(ratio: number, t: WidgetTheme) {
  const r = (RING - STROKE) / 2;
  const circ = 2 * Math.PI * r;
  const mid = RING / 2;
  const arc =
    ratio > 0
      ? `<circle cx="${mid}" cy="${mid}" r="${r}" fill="none" stroke="${t.accent}" stroke-width="${STROKE}" stroke-linecap="round" stroke-dasharray="${(circ * Math.min(1, ratio)).toFixed(1)} ${circ.toFixed(1)}" transform="rotate(-90 ${mid} ${mid})"/>`
      : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${RING}" height="${RING}" viewBox="0 0 ${RING} ${RING}"><circle cx="${mid}" cy="${mid}" r="${r}" fill="none" stroke="${t.ring}" stroke-width="${STROKE}"/>${arc}</svg>`;
}

function ProgressBody({ mode }: { mode: 'dark' | 'light' }) {
  const t = widgetTheme(mode);
  const signedIn = !!useStore.getState().userId;
  const { rows, done } = todayRows();
  const due = rows.length;
  const caption = !signedIn ? 'Sign in' : due === 0 ? 'Rest day' : done >= due ? 'All done' : 'today';
  return (
    <FlexWidget
      clickAction="OPEN_APP"
      accessibilityLabel={signedIn ? `Today: ${done} of ${due} done` : 'Open Onit to sign in'}
      style={{ height: 'match_parent', width: 'match_parent', backgroundColor: t.bg, borderRadius: 24, alignItems: 'center', justifyContent: 'center' }}
    >
      <OverlapWidget style={{ width: RING, height: RING }}>
        <SvgWidget svg={ring(due ? done / due : 0, t)} style={{ width: RING, height: RING }} />
        <FlexWidget style={{ width: RING, height: RING, alignItems: 'center', justifyContent: 'center', flexDirection: 'column' }}>
          <TextWidget text={signedIn && due ? `${done}/${due}` : '-'} style={{ fontSize: 22, fontWeight: '800', color: t.text }} />
          <TextWidget text={caption} style={{ fontSize: 11, color: t.muted }} />
        </FlexWidget>
      </OverlapWidget>
    </FlexWidget>
  );
}

export function ProgressWidget() {
  return { light: <ProgressBody mode="light" />, dark: <ProgressBody mode="dark" /> };
}

function HabitBody({ mode, widgetId }: { mode: 'dark' | 'light'; widgetId: number }) {
  const t = widgetTheme(mode);
  const s = useStore.getState();
  const habitId = s.settings.widgetHabits?.[String(widgetId)];
  const habit = habitId ? s.habits[habitId] : undefined;
  const frame = { height: 'match_parent', width: 'match_parent', backgroundColor: t.bg, borderRadius: 24, padding: 12 } as const;

  if (!s.userId || !habit || habit.deleted) {
    return (
      <FlexWidget clickAction="OPEN_APP" style={{ ...frame, alignItems: 'center', justifyContent: 'center' }}>
        <TextWidget
          text={!s.userId ? 'Open Onit to sign in' : 'Habit not found. Long-press to pick another.'}
          style={{ fontSize: 13, color: t.muted, textAlign: 'center' }}
        />
      </FlexWidget>
    );
  }

  const values = indexCheckIns(s.checkIns).values[habit.id] ?? {};
  const date = today();
  const weekStart = s.settings.weekStart;
  const value = values[date];
  const done = isDoneOn(habit, values, date, weekStart);
  const over = isOver(habit, value);
  const measurable = habit.type !== 'simple';
  const fill = (over ? t.danger : habit.color) as Hex;
  const amount = periodTotal(habit, values, date, weekStart);
  const progress = measurable
    ? `${formatAmount(amount)}/${formatAmount(habit.target)} ${habit.unit}${habit.schedule.kind === 'total' ? ` this ${periodWord(habit.schedule.period)}` : ''}`.trim()
    : done
      ? 'Done today'
      : 'Not done yet';

  return (
    <FlexWidget clickAction="OPEN_APP" style={{ ...frame, flexDirection: 'column', justifyContent: 'space-between' }}>
      <FlexWidget style={{ flexDirection: 'column', width: 'match_parent' }}>
        <TextWidget text={habit.name} maxLines={2} truncate="END" style={{ fontSize: 15, fontWeight: '700', color: t.text }} />
        <TextWidget text={progress} maxLines={1} truncate="END" style={{ fontSize: 12, color: over ? t.danger : t.muted }} />
      </FlexWidget>
      <FlexWidget style={{ width: 'match_parent', alignItems: 'flex-end' }}>
        <FlexWidget
          clickAction="TOGGLE"
          clickActionData={{ habitId: habit.id }}
          accessibilityLabel={measurable ? `Add ${formatAmount(habit.step)} ${habit.unit} to ${habit.name}` : `${habit.name}: ${done ? 'done' : 'not done'}`}
          style={{
            width: 52,
            height: 52,
            borderRadius: 26,
            borderWidth: 2,
            borderColor: (done || over ? fill : `${habit.color}8C`) as Hex,
            backgroundColor: (done || over ? fill : '#00000000') as Hex,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <TextWidget
            text={over ? '!' : done || !measurable ? '✓' : '+'}
            style={{ fontSize: 24, fontWeight: 'bold', color: (done || over ? t.onAccent : habit.color) as Hex }}
          />
        </FlexWidget>
      </FlexWidget>
    </FlexWidget>
  );
}

export function HabitWidget(widgetId: number) {
  return { light: <HabitBody mode="light" widgetId={widgetId} />, dark: <HabitBody mode="dark" widgetId={widgetId} /> };
}
