import { addDays, parseDate, toDateStr, WEEKDAYS, weekday } from './date';
import { currentHabitColor, HABIT_COLORS } from './habitColors';
import type { CheckIn, Habit, Period, Schedule } from './types';

export interface Metric {
  key: string;
  label: string;
  unit: string;
  /** Sensible amount per tap. */
  step: number;
}

export const METRICS: Metric[] = [
  { key: 'count', label: 'Count', unit: 'times', step: 1 },
  { key: 'minutes', label: 'Minutes', unit: 'min', step: 5 },
  { key: 'hours', label: 'Hours', unit: 'h', step: 0.5 },
  { key: 'pages', label: 'Pages', unit: 'pages', step: 5 },
  { key: 'steps', label: 'Steps', unit: 'steps', step: 1000 },
  { key: 'km', label: 'Kilometres', unit: 'km', step: 1 },
  { key: 'miles', label: 'Miles', unit: 'mi', step: 1 },
  { key: 'glasses', label: 'Glasses', unit: 'glasses', step: 1 },
  { key: 'litres', label: 'Litres', unit: 'L', step: 0.25 },
  { key: 'kg', label: 'Kilograms', unit: 'kg', step: 1 },
  { key: 'calories', label: 'Calories', unit: 'kcal', step: 100 },
  { key: 'custom', label: 'Custom', unit: '', step: 1 },
];

export const metricFor = (key: string) => METRICS.find((m) => m.key === key) ?? METRICS[METRICS.length - 1];

export const EVERY_DAY: Extract<Schedule, { kind: 'days' }> = { kind: 'days', days: [0, 1, 2, 3, 4, 5, 6] };

/** Fills in fields added after v1 so older local and server rows keep working. */
export function normalizeHabit(raw: Partial<Habit>): Habit {
  const legacyCount = raw.type === 'count';
  const type = raw.type === 'simple' ? 'simple' : 'goal';
  let target = Number(raw.target ?? 1);
  if (type === 'goal' && !(target > 0)) target = 1;
  const schedule = raw.schedule as Schedule | undefined;
  const validSchedule =
    schedule &&
    ((schedule.kind === 'days' && Array.isArray(schedule.days) && schedule.days.length > 0) ||
      (schedule.kind === 'weekly' && schedule.times >= 1) ||
      // Totals only make sense for amounts you reach (not limits or yes/no habits).
      (schedule.kind === 'total' &&
        (schedule.period === 'week' || schedule.period === 'month') &&
        type === 'goal' &&
        raw.goal_dir !== 'atMost'));
  return {
    id: raw.id as string,
    name: raw.name ?? '',
    description: raw.description ?? '',
    emoji: raw.emoji ?? '✅',
    color: currentHabitColor(raw.color ?? HABIT_COLORS[0]),
    type,
    metric: type === 'simple' ? '' : raw.metric || (legacyCount ? 'count' : 'custom'),
    target: type === 'simple' ? 1 : target,
    goal_dir: type !== 'simple' && raw.goal_dir === 'atMost' ? 'atMost' : 'atLeast',
    step: Number(raw.step ?? 1) || 1,
    unit: raw.unit ?? '',
    schedule: validSchedule ? schedule : EVERY_DAY,
    reminders: Array.isArray(raw.reminders) ? raw.reminders : [],
    sort_order: Number(raw.sort_order ?? 0),
    archived: !!raw.archived,
    deleted: !!raw.deleted,
    created_at: raw.created_at ?? new Date().toISOString(),
  };
}

export function normalizeCheckIn(raw: Partial<CheckIn>): CheckIn {
  const value = Number(raw.value ?? 0) || 0;
  return {
    habit_id: raw.habit_id as string,
    date: String(raw.date).slice(0, 10),
    value,
    note: raw.note ?? '',
    skipped: !!raw.skipped,
    // Rows from before v1.2 have no flag; a positive amount means something was logged.
    logged: raw.logged ?? value > 0,
  };
}

export function isScheduledDay(h: Habit, date: string): boolean {
  return h.schedule.kind !== 'days' || h.schedule.days.includes(weekday(date));
}

export function weekStartOf(date: string, weekStart: number): string {
  return addDays(date, -((weekday(date) - weekStart + 7) % 7));
}

/** First day of the week or month containing `date`. */
export function periodStartOf(date: string, period: Period, weekStart: number): string {
  if (period === 'week') return weekStartOf(date, weekStart);
  return `${date.slice(0, 7)}-01`;
}

/** First day of the period after the one containing `date`. */
export function nextPeriodStart(date: string, period: Period, weekStart: number): string {
  if (period === 'week') return addDays(weekStartOf(date, weekStart), 7);
  const d = parseDate(date);
  return toDateStr(new Date(d.getFullYear(), d.getMonth() + 1, 1));
}

export function periodWord(period: Period): string {
  return period === 'week' ? 'week' : 'month';
}

export function describeSchedule(s: Schedule, weekStart = 1): string {
  if (s.kind === 'total') return s.period === 'week' ? 'Weekly total' : 'Monthly total';
  if (s.kind === 'weekly') return s.times === 1 ? 'Once a week' : `${s.times} times a week`;
  const days = [...s.days].sort((a, b) => ((a - weekStart + 7) % 7) - ((b - weekStart + 7) % 7));
  const key = [...s.days].sort().join('');
  if (key === '0123456') return 'Every day';
  if (key === '12345') return 'Weekdays';
  if (key === '06') return 'Weekends';
  if (days.length === 1) return `Every ${WEEKDAYS[days[0]]}`;
  return days.map((d) => WEEKDAYS[d].slice(0, 3)).join(', ');
}

export function formatAmount(n: number): string {
  if (Number.isInteger(n)) return n.toLocaleString();
  return String(Math.round(n * 100) / 100);
}

export function describeTarget(h: Habit): string | null {
  if (h.type === 'simple') return null;
  const amount = `${formatAmount(h.target)} ${h.unit}`.trim();
  if (h.schedule.kind === 'total') return `${amount} a ${periodWord(h.schedule.period)}`;
  return h.goal_dir === 'atMost' ? `max ${amount}` : amount;
}
