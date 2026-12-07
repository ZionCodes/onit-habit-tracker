import AsyncStorage from '@react-native-async-storage/async-storage';
import { randomUUID } from 'expo-crypto';
import { useMemo } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { buildIndex, type SkipsByHabit, type ValuesByHabit } from './checkInIndex';
import { addDays } from './date';
import { normalizeCheckIn, normalizeHabit } from './habits';
import { pauseEnd } from './stats';
import type { CheckIn, Habit, Settings } from './types';

export const ciKey = (habitId: string, date: string) => `${habitId}|${date}`;

/** Maps a record id to the revision at which it last changed locally. */
type Dirty = Record<string, number>;

interface DataState {
  userId: string | null;
  habits: Record<string, Habit>;
  checkIns: Record<string, CheckIn>;
  dirtyHabits: Dirty;
  dirtyCheckIns: Dirty;
  habitsCursor: string | null;
  checkInsCursor: string | null;
  lastSyncedAt: string | null;
  settings: Settings;
}

interface Actions {
  saveHabit: (input: Omit<Habit, 'id' | 'sort_order' | 'archived' | 'deleted' | 'created_at'> & { id?: string }) => string;
  setArchived: (id: string, archived: boolean) => void;
  deleteHabit: (id: string) => void;
  /** Persist a new order for the given habit ids (the rest keep their relative order after them). */
  reorder: (ids: string[]) => void;
  /** Log an amount (or 1/0 for yes/no habits). Un-skips the day; keeps its note. */
  setValue: (habitId: string, date: string, value: number) => void;
  /** Remove the day's amount entirely (nothing logged). Keeps its note. */
  clearDay: (habitId: string, date: string) => void;
  setSkipped: (habitId: string, date: string, skipped: boolean) => void;
  setNote: (habitId: string, date: string, note: string) => void;
  /**
   * Skip `days` days in a row, starting `from` (or the day after, when `from` already has
   * something logged). Days with a logged amount are left alone.
   */
  pauseHabit: (habitId: string, from: string, days: number) => void;
  /** End a pause: un-skip the run of skipped days that starts `from` (or the day after). */
  resumeHabit: (habitId: string, from: string) => void;
  /** Put back an earlier version of a day (used by Undo). `null` clears the day. */
  restoreCheckIn: (habitId: string, date: string, previous: CheckIn | null) => void;
  /** Bring back a deleted habit together with its check-ins (used by Undo). */
  restoreHabit: (habit: Habit, checkIns: CheckIn[]) => void;
  setSettings: (patch: Partial<Settings>) => void;
  /** Merge rows pulled from the server. Local unsynced edits win. */
  applyRemote: (habits: Habit[], checkIns: CheckIn[], cursors: { habits?: string; checkIns?: string }) => void;
  /** Clear dirty flags for records that haven't changed since `snapshot` was taken. */
  markClean: (kind: 'habits' | 'checkIns', snapshot: Dirty) => void;
  importBackup: (habits: Habit[], checkIns: CheckIn[]) => void;
  /** Wipe local data when a different account signs in. */
  switchAccount: (userId: string) => void;
  signOutReset: () => void;
  setSynced: () => void;
}

const empty: Omit<DataState, 'settings'> = {
  userId: null,
  habits: {},
  checkIns: {},
  dirtyHabits: {},
  dirtyCheckIns: {},
  habitsCursor: null,
  checkInsCursor: null,
  lastSyncedAt: null,
};

let rev = Date.now();
const nextRev = () => ++rev;

type SetState = (fn: (s: DataState) => Partial<DataState>) => void;

/** Merge fields into one day's check-in and mark it for syncing. */
function patchDay(set: SetState, habitId: string, date: string, patch: Partial<CheckIn>) {
  const key = ciKey(habitId, date);
  set((s) => {
    const prev = s.checkIns[key] ?? { habit_id: habitId, date, value: 0, note: '', skipped: false, logged: false };
    return {
      checkIns: { ...s.checkIns, [key]: { ...prev, ...patch, habit_id: habitId, date } },
      dirtyCheckIns: { ...s.dirtyCheckIns, [key]: nextRev() },
    };
  });
}

export const useStore = create<DataState & Actions>()(
  persist(
    (set, get) => ({
      ...empty,
      settings: { theme: 'system', view: 'detailed', weekStart: 1 },

      saveHabit: (input) => {
        const existing = input.id ? get().habits[input.id] : undefined;
        const id = existing?.id ?? randomUUID();
        const habits = get().habits;
        const maxOrder = Object.values(habits).reduce((m, h) => Math.max(m, h.sort_order), -1);
        const habit: Habit = {
          ...input,
          id,
          sort_order: existing?.sort_order ?? maxOrder + 1,
          archived: existing?.archived ?? false,
          deleted: false,
          created_at: existing?.created_at ?? new Date().toISOString(),
        };
        set((s) => ({
          habits: { ...s.habits, [id]: habit },
          dirtyHabits: { ...s.dirtyHabits, [id]: nextRev() },
        }));
        return id;
      },

      setArchived: (id, archived) => {
        const h = get().habits[id];
        if (!h) return;
        set((s) => ({
          habits: { ...s.habits, [id]: { ...h, archived } },
          dirtyHabits: { ...s.dirtyHabits, [id]: nextRev() },
        }));
      },

      deleteHabit: (id) => {
        const h = get().habits[id];
        if (!h) return;
        set((s) => ({
          habits: { ...s.habits, [id]: { ...h, deleted: true } },
          dirtyHabits: { ...s.dirtyHabits, [id]: nextRev() },
        }));
      },

      reorder: (ids) => {
        const rest = Object.values(get().habits)
          .filter((h) => !ids.includes(h.id))
          .sort((a, b) => a.sort_order - b.sort_order)
          .map((h) => h.id);
        set((s) => {
          const habits = { ...s.habits };
          const dirtyHabits = { ...s.dirtyHabits };
          [...ids, ...rest].forEach((id, idx) => {
            const h = habits[id];
            if (h && h.sort_order !== idx) {
              habits[id] = { ...h, sort_order: idx };
              dirtyHabits[id] = nextRev();
            }
          });
          return { habits, dirtyHabits };
        });
      },

      setValue: (habitId, date, value) =>
        patchDay(set, habitId, date, { value: Math.max(0, value), logged: true, skipped: false }),

      clearDay: (habitId, date) => patchDay(set, habitId, date, { value: 0, logged: false, skipped: false }),

      setSkipped: (habitId, date, skipped) =>
        patchDay(set, habitId, date, skipped ? { value: 0, logged: false, skipped: true } : { skipped: false }),

      setNote: (habitId, date, note) => patchDay(set, habitId, date, { note }),

      pauseHabit: (habitId, from, days) => {
        const loggedFrom = indexCheckIns(get().checkIns).values[habitId]?.[from] !== undefined;
        const start = loggedFrom ? addDays(from, 1) : from;
        const values = indexCheckIns(get().checkIns).values[habitId] ?? {};
        for (let i = 0; i < days; i++) {
          const d = addDays(start, i);
          if (values[d] === undefined) patchDay(set, habitId, d, { value: 0, logged: false, skipped: true });
        }
      },

      resumeHabit: (habitId, from) => {
        const skips = indexCheckIns(get().checkIns).skips[habitId] ?? {};
        const end = pauseEnd(skips, from);
        if (!end) return;
        for (let d = skips[from] ? from : addDays(from, 1); d <= end; d = addDays(d, 1)) {
          patchDay(set, habitId, d, { skipped: false });
        }
      },

      restoreCheckIn: (habitId, date, previous) =>
        patchDay(set, habitId, date, previous ?? { value: 0, logged: false, skipped: false, note: '' }),

      restoreHabit: (habit, restored) => {
        set((s) => {
          const checkIns = { ...s.checkIns };
          const dirtyCheckIns = { ...s.dirtyCheckIns };
          for (const c of restored) {
            const key = ciKey(c.habit_id, c.date);
            checkIns[key] = c;
            dirtyCheckIns[key] = nextRev();
          }
          return {
            habits: { ...s.habits, [habit.id]: { ...habit, deleted: false } },
            dirtyHabits: { ...s.dirtyHabits, [habit.id]: nextRev() },
            checkIns,
            dirtyCheckIns,
          };
        });
      },

      setSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),

      applyRemote: (remoteHabits, remoteCheckIns, cursors) => {
        set((s) => {
          const habits = { ...s.habits };
          const checkIns = { ...s.checkIns };
          const deletedIds = new Set<string>();
          for (const h of remoteHabits) {
            if (s.dirtyHabits[h.id]) continue;
            if (h.deleted) {
              delete habits[h.id];
              deletedIds.add(h.id);
            } else {
              habits[h.id] = h;
            }
          }
          for (const c of remoteCheckIns) {
            const key = ciKey(c.habit_id, c.date);
            if (s.dirtyCheckIns[key] || deletedIds.has(c.habit_id)) continue;
            checkIns[key] = c;
          }
          if (deletedIds.size) {
            for (const key of Object.keys(checkIns)) {
              if (deletedIds.has(checkIns[key].habit_id)) delete checkIns[key];
            }
          }
          return {
            habits,
            checkIns,
            habitsCursor: cursors.habits ?? s.habitsCursor,
            checkInsCursor: cursors.checkIns ?? s.checkInsCursor,
          };
        });
      },

      markClean: (kind, snapshot) => {
        set((s) => {
          if (kind === 'habits') {
            const dirtyHabits = { ...s.dirtyHabits };
            const habits = { ...s.habits };
            const checkIns = { ...s.checkIns };
            for (const [id, r] of Object.entries(snapshot)) {
              if (dirtyHabits[id] !== r) continue;
              delete dirtyHabits[id];
              // A deleted habit is gone from the server's point of view too; drop it locally.
              if (habits[id]?.deleted) {
                delete habits[id];
                for (const key of Object.keys(checkIns)) {
                  if (checkIns[key].habit_id === id) delete checkIns[key];
                }
              }
            }
            return { dirtyHabits, habits, checkIns };
          }
          const dirtyCheckIns = { ...s.dirtyCheckIns };
          for (const [key, r] of Object.entries(snapshot)) {
            if (dirtyCheckIns[key] === r) delete dirtyCheckIns[key];
          }
          return { dirtyCheckIns };
        });
      },

      importBackup: (importedHabits, importedCheckIns) => {
        set((s) => {
          const habits = { ...s.habits };
          const checkIns = { ...s.checkIns };
          const dirtyHabits = { ...s.dirtyHabits };
          const dirtyCheckIns = { ...s.dirtyCheckIns };
          for (const raw of importedHabits) {
            const h = normalizeHabit(raw);
            habits[h.id] = h;
            dirtyHabits[h.id] = nextRev();
          }
          for (const raw of importedCheckIns) {
            const c = normalizeCheckIn(raw);
            const key = ciKey(c.habit_id, c.date);
            checkIns[key] = c;
            dirtyCheckIns[key] = nextRev();
          }
          return { habits, checkIns, dirtyHabits, dirtyCheckIns };
        });
      },

      switchAccount: (userId) => {
        if (get().userId === userId) return;
        set({ ...empty, userId });
      },

      signOutReset: () => set({ ...empty }),

      setSynced: () => set({ lastSyncedAt: new Date().toISOString() }),
    }),
    {
      name: 'habit-tracker-store',
      version: 4,
      // v2 added schedules, metrics and descriptions; v3 added limits, notes, skips and `logged`;
      // v4 moved habits to the 1.6 colour set (normalizeHabit maps the old colours).
      migrate: (persisted, version) => {
        const state = persisted as DataState;
        if (version < 4 && state?.habits) {
          state.habits = Object.fromEntries(Object.entries(state.habits).map(([id, h]) => [id, normalizeHabit(h)]));
        }
        if (version < 3 && state?.checkIns) {
          state.checkIns = Object.fromEntries(Object.entries(state.checkIns).map(([k, c]) => [k, normalizeCheckIn(c)]));
        }
        return state;
      },
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ userId, habits, checkIns, dirtyHabits, dirtyCheckIns, habitsCursor, checkInsCursor, lastSyncedAt, settings }) => ({
        userId,
        habits,
        checkIns,
        dirtyHabits,
        dirtyCheckIns,
        habitsCursor,
        checkInsCursor,
        lastSyncedAt,
        settings,
      }),
    },
  ),
);

// ---- Derived data ---------------------------------------------------------

export type { SkipsByHabit, ValuesByHabit } from './checkInIndex';

let indexSource: Record<string, CheckIn> | null = null;
let indexResult: ReturnType<typeof buildIndex> = { values: {}, skips: {} };

/** Cached on the check-ins object; unchanged habits keep their objects (see buildIndex). */
export function indexCheckIns(checkIns: Record<string, CheckIn>): ReturnType<typeof buildIndex> {
  if (checkIns !== indexSource) {
    indexResult = buildIndex(checkIns, indexResult);
    indexSource = checkIns;
  }
  return indexResult;
}

export function useValuesByHabit(): ValuesByHabit {
  return indexCheckIns(useStore((s) => s.checkIns)).values;
}

export function useSkipsByHabit(): SkipsByHabit {
  return indexCheckIns(useStore((s) => s.checkIns)).skips;
}

const byOrder = (a: Habit, b: Habit) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at);

export function useHabitList(which: 'active' | 'archived' = 'active'): Habit[] {
  const habits = useStore((s) => s.habits);
  return useMemo(
    () =>
      Object.values(habits)
        .filter((h) => !h.deleted && (which === 'archived' ? h.archived : !h.archived))
        .sort(byOrder),
    [habits, which],
  );
}
