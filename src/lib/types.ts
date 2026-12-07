/**
 * `simple` = yes/no check-off. `goal` = measurable amount with a daily target.
 * `count` is a legacy value from v1; it is normalized to `goal` on load.
 */
export type HabitType = 'simple' | 'goal' | 'count';

/**
 * Specific weekdays (0 = Sunday … 6 = Saturday), a number of days per week, or (measurable
 * habits only) a total to reach over a week or a month, logged on any days.
 */
export type Schedule =
  | { kind: 'days'; days: number[] }
  | { kind: 'weekly'; times: number }
  | { kind: 'total'; period: Period };

export type Period = 'week' | 'month';

export interface Habit {
  id: string;
  name: string;
  description: string;
  emoji: string;
  color: string;
  type: HabitType;
  /** Key into METRICS for measurable habits; '' for yes/no habits. */
  metric: string;
  /** Daily target, or the week/month total for `total` schedules. Yes/no habits use 1. */
  target: number;
  /** Measurable habits: reach at least the target, or stay at or under it (a limit). */
  goal_dir: 'atLeast' | 'atMost';
  /** Amount added per tap for measurable habits. */
  step: number;
  unit: string;
  schedule: Schedule;
  /** Reminder times as "HH:MM", local time. */
  reminders: string[];
  sort_order: number;
  archived: boolean;
  deleted: boolean;
  created_at: string;
}

export interface CheckIn {
  habit_id: string;
  /** Local calendar day, "YYYY-MM-DD". */
  date: string;
  value: number;
  note?: string;
  /** An excused day: neither done nor missed. */
  skipped?: boolean;
  /** False once the day is cleared. Matters for limits, where logging 0 is a success. */
  logged?: boolean;
}

export type ThemePref = 'system' | 'dark' | 'light';
export type ViewMode = 'detailed' | 'minimal';

export interface Settings {
  theme: ThemePref;
  view: ViewMode;
  /** 0 = Sunday, 1 = Monday. */
  weekStart: 0 | 1;
  /** Today screen: sections for morning, afternoon and evening, from each habit's first reminder. */
  groupByTime?: boolean;
  /** Today screen: finished and resting habits move below the open ones (default on). */
  sinkDone?: boolean;
  /** Evening check-in: "HH:MM" for a nudge when habits are still open, or unset for off. */
  eveningCheckIn?: string;
  /** Colour scheme key from PALETTES in theme.ts; unset means the default. */
  palette?: string;
  /** Home-screen "one habit" widgets: widget id -> habit id. Kept on this phone only. */
  widgetHabits?: Record<string, string>;
  /** Automatic weekly backup: the folder the user picked, and when it last ran. */
  backupFolder?: string;
  lastAutoBackup?: string;
}
