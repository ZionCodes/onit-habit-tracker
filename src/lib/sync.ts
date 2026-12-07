import { AppState } from 'react-native';

import { normalizeCheckIn, normalizeHabit } from './habits';
import { useStore } from './store';
import { supabase } from './supabase';
import type { CheckIn, Habit } from './types';

const PAGE = 1000;
const CHUNK = 500;

let running: Promise<void> | null = null;
let queued = false;
let lastError: string | null = null;
const listeners = new Set<() => void>();

export function getSyncError() {
  return lastError;
}

export function onSyncStatus(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Push local changes, then pull anything newer from Supabase. Concurrent calls coalesce. */
export function sync(): Promise<void> {
  if (running) {
    queued = true;
    return running;
  }
  running = (async () => {
    try {
      do {
        queued = false;
        await syncOnce();
      } while (queued);
      lastError = null;
    } catch (e) {
      lastError = e instanceof Error ? e.message : String(e);
    } finally {
      running = null;
      listeners.forEach((fn) => fn());
    }
  })();
  return running;
}

async function upsertChunks(table: string, rows: object[], onConflict?: string) {
  for (let i = 0; i < rows.length; i += CHUNK) {
    const { error } = await supabase.from(table).upsert(rows.slice(i, i + CHUNK), onConflict ? { onConflict } : undefined);
    if (error) throw new Error(error.message);
  }
}

async function pullTable(table: string, cursor: string | null) {
  const rows: Record<string, unknown>[] = [];
  for (let from = 0; ; from += PAGE) {
    let q = supabase.from(table).select('*');
    if (cursor) q = q.gt('updated_at', cursor);
    const { data, error } = await q.order('updated_at', { ascending: true }).range(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    rows.push(...data);
    if (data.length < PAGE) break;
  }
  const last = rows[rows.length - 1]?.updated_at as string | undefined;
  return { rows, cursor: last };
}

function rowToHabit(r: Record<string, any>): Habit {
  const { user_id: _userId, updated_at: _updatedAt, ...rest } = r;
  return normalizeHabit(rest);
}

function rowToCheckIn(r: Record<string, any>): CheckIn {
  return normalizeCheckIn(r);
}

async function syncOnce() {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return;
  const userId = session.user.id;
  const store = useStore.getState;

  // Push habits before check-ins so the foreign key is always satisfied.
  const habitSnap = { ...store().dirtyHabits };
  const habitRows = Object.keys(habitSnap)
    .map((id) => store().habits[id])
    .filter(Boolean)
    .map((h) => ({ ...h, user_id: userId }));
  await upsertChunks('habits', habitRows);
  store().markClean('habits', habitSnap);

  const ciSnap = { ...store().dirtyCheckIns };
  const ciRows = Object.keys(ciSnap)
    .map((key) => store().checkIns[key])
    .filter(Boolean)
    .map((c) => ({ ...c, user_id: userId }));
  await upsertChunks('check_ins', ciRows, 'habit_id,date');
  store().markClean('checkIns', ciSnap);

  const habits = await pullTable('habits', store().habitsCursor);
  const checkIns = await pullTable('check_ins', store().checkInsCursor);
  store().applyRemote(habits.rows.map(rowToHabit), checkIns.rows.map(rowToCheckIn), {
    habits: habits.cursor,
    checkIns: checkIns.cursor,
  });
  store().setSynced();
}

/** Sync shortly after local edits and whenever the app returns to the foreground. */
export function startAutoSync() {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const schedule = (delay: number) => {
    clearTimeout(timer);
    timer = setTimeout(sync, delay);
  };

  const unsubStore = useStore.subscribe((s, prev) => {
    if (s.dirtyHabits !== prev.dirtyHabits || s.dirtyCheckIns !== prev.dirtyCheckIns) {
      if (Object.keys(s.dirtyHabits).length || Object.keys(s.dirtyCheckIns).length) schedule(1500);
    }
  });
  const appState = AppState.addEventListener('change', (state) => {
    if (state === 'active') schedule(0);
  });
  schedule(0);

  return () => {
    clearTimeout(timer);
    unsubStore();
    appState.remove();
  };
}
