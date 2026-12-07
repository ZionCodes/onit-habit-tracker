import { addDays, toDateStr, today, weekday } from './date';
import { isScheduledDay, nextPeriodStart, periodStartOf, weekStartOf } from './habits';
import type { Habit } from './types';

/** Days marked as skipped (excused), keyed by date. */
export type Skips = Record<string, true>;
const NO_SKIPS: Skips = {};

/** `value` is undefined when nothing was logged that day. */
export function isDone(h: Habit, value: number | undefined): boolean {
  if (value === undefined) return false;
  if (h.type === 'simple') return value >= 1;
  if (h.goal_dir === 'atMost') return value <= h.target;
  return value >= h.target;
}

/** A limit habit whose logged amount went over the limit. */
export function isOver(h: Habit, value: number | undefined): boolean {
  return h.type !== 'simple' && h.goal_dir === 'atMost' && value !== undefined && value > h.target;
}

/** Heatmap intensity: 0 = nothing, 4 = done, 1-3 = partial progress. */
export function level(h: Habit, value: number | undefined): 0 | 1 | 2 | 3 | 4 {
  if (h.schedule.kind === 'total') {
    // A day is "full" when it logged its fair share of the week's or month's total.
    if (!value) return 0;
    const share = h.target / (h.schedule.period === 'week' ? 7 : 30);
    const ratio = share > 0 ? value / share : 1;
    return ratio >= 1 ? 4 : ratio < 1 / 3 ? 1 : ratio < 2 / 3 ? 2 : 3;
  }
  if (isDone(h, value)) return 4;
  if (!value || h.goal_dir === 'atMost') return 0;
  const ratio = h.target > 0 ? value / h.target : 1;
  return ratio < 1 / 3 ? 1 : ratio < 2 / 3 ? 2 : 3;
}

export const LEVEL_ALPHA = [0, 0.3, 0.5, 0.72, 1];

/** Days done in the week containing `date`, counting only days up to `date`. */
export function weekCount(h: Habit, values: Record<string, number>, date: string, weekStart: number): number {
  const ws = weekStartOf(date, weekStart);
  let n = 0;
  for (let i = 0; i < 7; i++) {
    const d = addDays(ws, i);
    if (d > date) break;
    if (isDone(h, values[d])) n++;
  }
  return n;
}

function sumBetween(values: Record<string, number>, from: string, to: string): number {
  let total = 0;
  for (let d = from; d <= to; d = addDays(d, 1)) total += values[d] ?? 0;
  return total;
}

/** Total habits: the amount logged so far in the week or month containing `date`, up to `date`. */
export function periodTotal(h: Habit, values: Record<string, number>, date: string, weekStart: number): number {
  if (h.schedule.kind !== 'total') return values[date] ?? 0;
  return sumBetween(values, periodStartOf(date, h.schedule.period, weekStart), date);
}

/** Whether the habit counts as done on `date`. A total counts once the period's total is reached. */
export function isDoneOn(h: Habit, values: Record<string, number>, date: string, weekStart: number): boolean {
  if (h.schedule.kind === 'total') return periodTotal(h, values, date, weekStart) >= h.target;
  return isDone(h, values[date]);
}

/**
 * A pause is a run of skipped days that starts today (or tomorrow, when today is already
 * logged) and lasts at least two days. Returns its last day, or null when not paused.
 */
export function pauseEnd(skips: Skips, date: string): string | null {
  const start = skips[date] ? date : skips[addDays(date, 1)] ? addDays(date, 1) : null;
  if (!start) return null;
  let end = start;
  while (skips[addDays(end, 1)]) end = addDays(end, 1);
  return end > start ? end : null;
}

/** Whether the habit asks for attention on `date`. */
export function isDue(h: Habit, values: Record<string, number>, date: string, weekStart: number, skips: Skips = NO_SKIPS): boolean {
  if (skips[date]) return false;
  if (h.schedule.kind === 'days') return isScheduledDay(h, date);
  if (h.schedule.kind === 'total') {
    // Due until the period's total is reached; a day that logged something stays listed.
    if (values[date] !== undefined) return true;
    const start = periodStartOf(date, h.schedule.period, weekStart);
    return sumBetween(values, start, addDays(date, -1)) < h.target;
  }
  if (isDone(h, values[date])) return true;
  const before = weekCount(h, values, addDays(date, -1), weekStart);
  const sameWeek = weekStartOf(addDays(date, -1), weekStart) === weekStartOf(date, weekStart);
  return (sameWeek ? before : 0) < h.schedule.times;
}

export interface HabitStats {
  currentStreak: number;
  bestStreak: number;
  streakUnit: 'day' | 'week' | 'month';
  /** Share of scheduled days (or weekly goals) met recently. */
  rate: number;
  rateLabel: string;
  totalDone: number;
  totalValue: number;
  byWeekday: number[];
  bestWeekday: number | null;
}

export function habitStats(
  h: Habit,
  values: Record<string, number> = {},
  now = today(),
  weekStart = 1,
  skips: Skips = NO_SKIPS,
): HabitStats {
  const done = (d: string) => isDone(h, values[d]);
  const doneDates = Object.keys(values).filter(done).sort();
  const created = toDateStr(new Date(h.created_at));
  const start = doneDates[0] && doneDates[0] < created ? doneDates[0] : created;

  const byWeekday = [0, 0, 0, 0, 0, 0, 0];
  for (const d of doneDates) byWeekday[weekday(d)]++;
  const maxWd = Math.max(...byWeekday);
  const common = {
    totalDone: doneDates.length,
    totalValue: Object.values(values).reduce((a, b) => a + b, 0),
    byWeekday,
    bestWeekday: maxWd > 0 ? byWeekday.indexOf(maxWd) : null,
  };

  if (h.schedule.kind === 'total') {
    const period = h.schedule.period;
    const thisP = periodStartOf(now, period, weekStart);
    const firstP = periodStartOf(start, period, weekStart);
    const next = (p: string) => nextPeriodStart(p, period, weekStart);
    const prev = (p: string) => periodStartOf(addDays(p, -1), period, weekStart);
    const totalOf = (p: string) => sumBetween(values, p, p === thisP ? now : addDays(next(p), -1));
    // Skipped days shrink that period's total in proportion, so a sick week can still count.
    const goalFor = (p: string) => {
      const end = addDays(next(p), -1);
      let days = 0;
      let skipped = 0;
      for (let d = p; d <= end; d = addDays(d, 1)) {
        days++;
        if (skips[d]) skipped++;
      }
      return (h.target * (days - skipped)) / days;
    };
    const met = (p: string) => totalOf(p) >= goalFor(p);

    let currentStreak = met(thisP) ? 1 : 0;
    for (let p = prev(thisP); p >= firstP && met(p); p = prev(p)) currentStreak++;

    let bestStreak = 0;
    let run = 0;
    for (let p = firstP; p <= thisP; p = next(p)) {
      if (met(p)) bestStreak = Math.max(bestStreak, ++run);
      else if (p !== thisP) run = 0;
    }

    let sum = 0;
    let n = 0;
    for (let p = prev(thisP); p >= firstP && n < 4; p = prev(p)) {
      const goal = goalFor(p);
      sum += goal > 0 ? Math.min(1, totalOf(p) / goal) : 1;
      n++;
    }
    const goalNow = goalFor(thisP);
    const rate = n ? sum / n : goalNow > 0 ? Math.min(1, totalOf(thisP) / goalNow) : 1;
    const label = n ? `last ${n === 1 ? '' : `${n} `}${period}${n === 1 ? '' : 's'}` : `this ${period}`;
    return { ...common, currentStreak, bestStreak, streakUnit: period, rate, rateLabel: label };
  }

  if (h.schedule.kind === 'weekly') {
    const times = h.schedule.times;
    const thisWeek = weekStartOf(now, weekStart);
    const firstWeek = weekStartOf(start, weekStart);
    // Skipped days lower that week's goal, so a sick week can still count.
    const goalFor = (ws: string) => {
      let skipped = 0;
      for (let i = 0; i < 7; i++) if (skips[addDays(ws, i)]) skipped++;
      return Math.max(0, times - skipped);
    };
    const met = (ws: string) => weekCount(h, values, ws === thisWeek ? now : addDays(ws, 6), weekStart) >= goalFor(ws);

    // The current week only adds to a streak; it can't break one until it's over.
    let currentStreak = met(thisWeek) ? 1 : 0;
    for (let ws = addDays(thisWeek, -7); ws >= firstWeek && met(ws); ws = addDays(ws, -7)) currentStreak++;

    let bestStreak = 0;
    let run = 0;
    for (let ws = firstWeek; ws <= thisWeek; ws = addDays(ws, 7)) {
      if (met(ws)) bestStreak = Math.max(bestStreak, ++run);
      else if (ws !== thisWeek) run = 0;
    }

    // Average progress over the last 4 finished weeks (or this week if none have finished).
    let sum = 0;
    let weeks = 0;
    for (let ws = addDays(thisWeek, -7); ws >= firstWeek && weeks < 4; ws = addDays(ws, -7)) {
      const goal = goalFor(ws);
      sum += goal ? Math.min(1, weekCount(h, values, addDays(ws, 6), weekStart) / goal) : 1;
      weeks++;
    }
    const goalNow = goalFor(thisWeek);
    const rate = weeks ? sum / weeks : goalNow ? Math.min(1, weekCount(h, values, now, weekStart) / goalNow) : 1;
    return { ...common, currentStreak, bestStreak, streakUnit: 'week', rate, rateLabel: weeks ? 'last 4 weeks' : 'this week' };
  }

  // Specific days: rest days and skipped days neither add to nor break a streak,
  // but a bonus check-in on a rest day counts.
  const scheduled = (d: string) => isScheduledDay(h, d) && !skips[d];
  let currentStreak = 0;
  for (let d = done(now) ? now : addDays(now, -1); d >= start; d = addDays(d, -1)) {
    if (done(d)) currentStreak++;
    else if (scheduled(d)) break;
  }

  let bestStreak = 0;
  let run = 0;
  for (let d = start; d <= now; d = addDays(d, 1)) {
    if (done(d)) bestStreak = Math.max(bestStreak, ++run);
    else if (scheduled(d) && d !== now) run = 0;
  }

  const windowStart = addDays(now, -29);
  const from = start > windowStart ? start : windowStart;
  let due = 0;
  let hit = 0;
  for (let d = from; d <= now; d = addDays(d, 1)) {
    if (!scheduled(d)) continue;
    if (d === now && !done(d)) continue; // today is still open
    due++;
    if (done(d)) hit++;
  }
  return { ...common, currentStreak, bestStreak, streakUnit: 'day', rate: due ? hit / due : 0, rateLabel: 'last 30 days' };
}

export function formatStreak(n: number, unit: HabitStats['streakUnit']) {
  return `${n} ${unit}${n === 1 ? '' : 's'}`;
}

/** Compact streak for tight rows: "22d", "3w", "2mo". */
export function formatStreakShort(n: number, unit: HabitStats['streakUnit']) {
  return `${n}${unit === 'day' ? 'd' : unit === 'week' ? 'w' : 'mo'}`;
}

/**
 * Due days and done days for one habit between two dates (inclusive). A day counts only
 * once the habit existed (or had something logged) and was due; done uses `isDoneOn`.
 * `openDay` (usually today) only counts once it's done, since it isn't over yet.
 */
export function completionBetween(
  h: Habit,
  values: Record<string, number> = {},
  skips: Skips = NO_SKIPS,
  from: string,
  to: string,
  weekStart: number,
  openDay?: string,
): { due: number; done: number } {
  const created = toDateStr(new Date(h.created_at));
  let due = 0;
  let done = 0;
  for (let d = from; d <= to; d = addDays(d, 1)) {
    if ((created > d && values[d] === undefined) || !isDue(h, values, d, weekStart, skips)) continue;
    const ok = isDoneOn(h, values, d, weekStart);
    if (d === openDay && !ok) continue;
    due++;
    if (ok) done++;
  }
  return { due, done };
}

/** Streak length in days, so streaks counted in weeks or months can be compared. */
export function streakDays(n: number, unit: HabitStats['streakUnit']) {
  return unit === 'day' ? n : unit === 'week' ? n * 7 : n * 30;
}
