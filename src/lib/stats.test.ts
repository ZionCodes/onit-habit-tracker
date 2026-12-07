/// <reference types="node" />
// Logic tests for streaks, schedules, limits, skips, totals and pauses. Run with `npm test`.
// Not bundled into the app: nothing imports this file.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { buildIndex } from './checkInIndex';
import { describeSchedule, describeTarget, nextPeriodStart, normalizeCheckIn, normalizeHabit, periodStartOf } from './habits';
import {
  completionBetween,
  formatStreakShort,
  habitStats,
  isDoneOn,
  isDue,
  isOver,
  level,
  pauseEnd,
  periodTotal,
  weekCount,
  type Skips,
} from './stats';

// 2026-09-28 is a Monday.
const now = '2026-09-28';
const base = { id: 'h', name: 'Run', created_at: '2026-09-01T12:00:00Z' };

describe('specific days', () => {
  const wd = normalizeHabit({ ...base, schedule: { kind: 'days', days: [1, 2, 3, 4, 5] } });
  const week = { '2026-09-21': 1, '2026-09-22': 1, '2026-09-23': 1, '2026-09-24': 1, '2026-09-25': 1 };

  test('streak survives the weekend and a pending today', () => {
    assert.equal(habitStats(wd, week, now).currentStreak, 5);
  });
  test('weekend is not due, Monday is', () => {
    assert.equal(isDue(wd, week, '2026-09-27', 1), false);
    assert.equal(isDue(wd, week, now, 1), true);
  });
  test('a missed scheduled day breaks the streak', () => {
    const missed: Record<string, number> = { ...week };
    delete missed['2026-09-25'];
    assert.equal(habitStats(wd, missed, now).currentStreak, 0);
    assert.equal(habitStats(wd, missed, now).bestStreak, 4);
  });
  test('schedule descriptions', () => {
    assert.equal(describeSchedule(wd.schedule), 'Weekdays');
    assert.equal(describeSchedule({ kind: 'days', days: [3] }), 'Every Wednesday');
  });
});

describe('times a week', () => {
  const wk = normalizeHabit({ ...base, schedule: { kind: 'weekly', times: 3 } });
  const v = { '2026-09-21': 1, '2026-09-23': 1, '2026-09-25': 1, '2026-09-15': 1, '2026-09-17': 1 };

  test('streak counts weeks', () => {
    const st = habitStats(wk, v, now, 1);
    assert.deepEqual([st.currentStreak, st.streakUnit], [1, 'week']);
    assert.equal(weekCount(wk, v, now, 1), 0);
  });
  test('not due once the week is met, but a done day stays listed', () => {
    const met = { ...v, '2026-09-28': 1, '2026-09-29': 1, '2026-09-30': 1 };
    assert.equal(isDue(wk, met, '2026-10-01', 1), false);
    assert.equal(isDue(wk, met, '2026-09-30', 1), true);
  });
});

describe('amounts and limits', () => {
  test('legacy count habits become goals', () => {
    const h = normalizeHabit({ ...base, type: 'count' as never, target: 0 });
    assert.deepEqual([h.type, h.target, h.metric], ['goal', 1, 'count']);
  });
  test('a target counts once reached', () => {
    const read = normalizeHabit({ ...base, type: 'goal', metric: 'pages', target: 20, unit: 'pages', step: 5 });
    assert.equal(habitStats(read, { [now]: 20 }, now).currentStreak, 1);
    assert.equal(habitStats(read, { [now]: 15 }, now).currentStreak, 0);
  });

  const screen = normalizeHabit({ ...base, type: 'goal', metric: 'minutes', target: 120, unit: 'min', goal_dir: 'atMost' });
  test('limits: nothing logged is not done, 0 is', () => {
    assert.equal(habitStats(screen, {}, now).currentStreak, 0);
    assert.equal(habitStats(screen, { [now]: 0 }, now).currentStreak, 1);
  });
  test('limits: going over breaks the streak', () => {
    assert.equal(habitStats(screen, { '2026-09-26': 90, '2026-09-27': 200, [now]: 60 }, now).currentStreak, 1);
    assert.deepEqual([isOver(screen, 121), isOver(screen, 120), isOver(screen, undefined)], [true, false, false]);
  });
  test('yes/no habits never get a limit', () => {
    assert.equal(normalizeHabit({ ...base, type: 'simple', goal_dir: 'atMost' }).goal_dir, 'atLeast');
  });
});

describe('skips', () => {
  const daily = normalizeHabit({ ...base });
  const v = { '2026-09-21': 1, '2026-09-22': 1, '2026-09-23': 1, '2026-09-25': 1, '2026-09-26': 1, '2026-09-27': 1 };
  const skips: Skips = { '2026-09-24': true };

  test('a skipped day keeps the streak', () => {
    assert.equal(habitStats(daily, v, now, 1, skips).currentStreak, 6);
    assert.equal(habitStats(daily, v, now, 1).currentStreak, 3);
    assert.equal(isDue(daily, v, '2026-09-24', 1, skips), false);
  });
  test('legacy check-ins get the logged flag', () => {
    assert.equal(normalizeCheckIn({ habit_id: 'h', date: now, value: 3 }).logged, true);
    assert.equal(normalizeCheckIn({ habit_id: 'h', date: now, value: 0 }).logged, false);
    assert.equal(normalizeCheckIn({ habit_id: 'h', date: now, value: 0, logged: true }).logged, true);
  });
});

describe('weekly and monthly totals', () => {
  const run = normalizeHabit({
    ...base,
    type: 'goal',
    metric: 'km',
    unit: 'km',
    target: 50,
    schedule: { kind: 'total', period: 'week' },
  });

  test('only amounts you reach can be totals', () => {
    assert.equal(run.schedule.kind, 'total');
    const limit = normalizeHabit({ ...base, type: 'goal', goal_dir: 'atMost', schedule: { kind: 'total', period: 'week' } });
    assert.equal(limit.schedule.kind, 'days');
    const simple = normalizeHabit({ ...base, type: 'simple', schedule: { kind: 'total', period: 'month' } });
    assert.equal(simple.schedule.kind, 'days');
    const junk = normalizeHabit({ ...base, type: 'goal', schedule: { kind: 'total', period: 'year' as never } });
    assert.equal(junk.schedule.kind, 'days');
  });
  test('period boundaries', () => {
    assert.equal(periodStartOf('2026-10-01', 'week', 1), '2026-09-28');
    assert.equal(periodStartOf('2026-10-17', 'month', 1), '2026-10-01');
    assert.equal(nextPeriodStart('2026-12-15', 'month', 1), '2027-01-01');
    assert.equal(nextPeriodStart('2026-10-01', 'week', 0), '2026-10-04');
  });
  test('the week adds up, and counts as done once reached', () => {
    const v = { '2026-09-28': 20, '2026-09-30': 30 };
    assert.equal(periodTotal(run, v, '2026-09-29', 1), 20);
    assert.equal(isDoneOn(run, v, '2026-09-29', 1), false);
    assert.equal(isDoneOn(run, v, '2026-09-30', 1), true);
  });
  test('due until reached; a logged day stays listed; a new week starts over', () => {
    const v = { '2026-09-28': 20, '2026-09-30': 30 };
    assert.equal(isDue(run, v, '2026-09-29', 1), true);
    assert.equal(isDue(run, v, '2026-09-30', 1), true);
    assert.equal(isDue(run, v, '2026-10-01', 1), false);
    assert.equal(isDue(run, v, '2026-10-05', 1), true);
  });
  test('streak counts weeks reached; this week only adds', () => {
    const v = { '2026-09-14': 50, '2026-09-21': 25, '2026-09-25': 25, '2026-09-28': 10 };
    const st = habitStats(run, v, '2026-09-29', 1);
    assert.deepEqual([st.currentStreak, st.bestStreak, st.streakUnit], [2, 2, 'week']);
  });
  test('monthly totals count months', () => {
    const month = normalizeHabit({ ...base, created_at: '2026-08-01T00:00:00Z', type: 'goal', target: 100, schedule: { kind: 'total', period: 'month' } });
    const v = { '2026-08-03': 60, '2026-08-20': 40, '2026-09-10': 100 };
    const st = habitStats(month, v, '2026-10-02', 1);
    assert.deepEqual([st.currentStreak, st.streakUnit], [2, 'month']);
    assert.equal(describeTarget({ ...month, unit: 'km' }), '100 km a month');
    assert.equal(describeSchedule(month.schedule), 'Monthly total');
  });
  test('history dots light up by share of the total', () => {
    // 50 km a week is about 7 km a day.
    assert.equal(level(run, undefined), 0);
    assert.equal(level(run, 2), 1);
    assert.equal(level(run, 8), 4);
  });
});

describe('pauses', () => {
  const run = (from: string, n: number): Skips => {
    const s: Skips = {};
    for (let i = 0; i < n; i++) s[`2026-10-${String(Number(from.slice(8)) + i).padStart(2, '0')}`] = true;
    return s;
  };
  test('a run of skipped days from today is a pause', () => {
    assert.equal(pauseEnd(run('2026-10-05', 7), '2026-10-05'), '2026-10-11');
  });
  test('a pause can start tomorrow', () => {
    assert.equal(pauseEnd(run('2026-10-06', 3), '2026-10-05'), '2026-10-08');
  });
  test('one skipped day is not a pause', () => {
    assert.equal(pauseEnd(run('2026-10-05', 1), '2026-10-05'), null);
    assert.equal(pauseEnd({}, '2026-10-05'), null);
  });
  test('paused days are not due and keep the streak', () => {
    const daily = normalizeHabit({ ...base });
    const v = { '2026-10-01': 1, '2026-10-02': 1 };
    const skips = run('2026-10-03', 5);
    assert.equal(isDue(daily, v, '2026-10-05', 1, skips), false);
    assert.equal(habitStats(daily, v, '2026-10-07', 1, skips).currentStreak, 2);
  });
});

describe('monthly completion', () => {
  test('counts due days from when the habit existed', () => {
    const h = normalizeHabit({ ...base, created_at: '2026-09-10T08:00:00Z' });
    const v = { '2026-09-10': 1, '2026-09-11': 1 };
    assert.deepEqual(completionBetween(h, v, {}, '2026-09-01', '2026-09-12', 1), { due: 3, done: 2 });
  });
  test('an open day counts only once done', () => {
    const h = normalizeHabit({ ...base });
    assert.deepEqual(completionBetween(h, { '2026-09-02': 1 }, {}, '2026-09-02', '2026-09-03', 1, '2026-09-03'), { due: 1, done: 1 });
    assert.deepEqual(completionBetween(h, { '2026-09-03': 1 }, {}, '2026-09-02', '2026-09-03', 1, '2026-09-03'), { due: 2, done: 1 });
  });
  test('skipped days are left out', () => {
    const h = normalizeHabit({ ...base });
    assert.deepEqual(completionBetween(h, { '2026-09-02': 1 }, { '2026-09-03': true }, '2026-09-02', '2026-09-04', 1), { due: 2, done: 1 });
  });
  test('short streak labels', () => {
    assert.deepEqual([formatStreakShort(22, 'day'), formatStreakShort(3, 'week'), formatStreakShort(2, 'month')], ['22d', '3w', '2mo']);
  });
});

describe('check-in index', () => {
  const ci = (habit_id: string, date: string, value: number, extra: object = {}) => ({ habit_id, date, value, logged: true, ...extra });
  test('values and skips per habit', () => {
    const { values, skips } = buildIndex({ a: ci('h1', '2026-10-01', 1), b: ci('h1', '2026-10-02', 0, { skipped: true, logged: false }) });
    assert.deepEqual(values, { h1: { '2026-10-01': 1 } });
    assert.deepEqual(skips, { h1: { '2026-10-02': true } });
  });
  test('an unchanged habit keeps the same object, a changed one gets a new one', () => {
    const first = buildIndex({ a: ci('h1', '2026-10-01', 1), b: ci('h2', '2026-10-01', 5) });
    const next = buildIndex({ a: ci('h1', '2026-10-01', 1), b: ci('h2', '2026-10-01', 6) }, first);
    assert.equal(next.values.h1, first.values.h1);
    assert.notEqual(next.values.h2, first.values.h2);
    assert.equal(next.values.h2['2026-10-01'], 6);
  });
  test('a removed entry counts as a change', () => {
    const first = buildIndex({ a: ci('h1', '2026-10-01', 1), b: ci('h1', '2026-10-02', 1) });
    const next = buildIndex({ a: ci('h1', '2026-10-01', 1) }, first);
    assert.notEqual(next.values.h1, first.values.h1);
    assert.deepEqual(next.values.h1, { '2026-10-01': 1 });
  });
});
