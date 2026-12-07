// Turns the flat check-in list into per-habit lookups. Pure (no React, no storage), so it
// can be unit-tested; store.ts caches it on the check-ins object.
import type { Skips } from './stats';
import type { CheckIn } from './types';

export type ValuesByHabit = Record<string, Record<string, number>>;
export type SkipsByHabit = Record<string, Skips>;

function sameMap<V>(a: Record<string, V> | undefined, b: Record<string, V>): boolean {
  if (!a) return false;
  const keys = Object.keys(b);
  if (keys.length !== Object.keys(a).length) return false;
  for (const k of keys) if (a[k] !== b[k]) return false;
  return true;
}

/**
 * habitId -> date -> logged value, and habitId -> skipped dates. Days with nothing logged
 * are absent. A habit whose entries didn't change keeps the same object as in `previous`,
 * so memoised cards and history grids for untouched habits skip re-rendering entirely.
 */
export function buildIndex(
  checkIns: Record<string, CheckIn>,
  previous?: { values: ValuesByHabit; skips: SkipsByHabit },
): { values: ValuesByHabit; skips: SkipsByHabit } {
  const values: ValuesByHabit = {};
  const skips: SkipsByHabit = {};
  for (const c of Object.values(checkIns)) {
    if (c.skipped) (skips[c.habit_id] ??= {})[c.date] = true;
    else if (c.logged ?? c.value > 0) (values[c.habit_id] ??= {})[c.date] = c.value;
  }
  if (previous) {
    for (const id of Object.keys(values)) if (sameMap(previous.values[id], values[id])) values[id] = previous.values[id];
    for (const id of Object.keys(skips)) if (sameMap(previous.skips[id], skips[id])) skips[id] = previous.skips[id];
  }
  return { values, skips };
}
