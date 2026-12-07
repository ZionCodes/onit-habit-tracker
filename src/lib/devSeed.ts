// Development-only sample data for checking layouts on the emulator. Never shipped:
// the only caller is gated behind __DEV__.
import { addDays, today, weekday } from './date';
import { EVERY_DAY } from './habits';
import { useStore } from './store';

function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

export function loadSampleHabits() {
  const store = useStore.getState();
  const r = rng(42);
  const now = today();
  const make = (input: Parameters<typeof store.saveHabit>[0], fill: (d: string, i: number) => number | null) => {
    const id = store.saveHabit(input);
    for (let i = 70; i >= 1; i--) {
      const d = addDays(now, -i);
      const v = fill(d, i);
      if (v !== null) useStore.getState().setValue(id, d, v);
    }
    return id;
  };
  const base = { description: '', reminders: [] as string[], step: 1, unit: '', metric: '', goal_dir: 'atLeast' as const, target: 1 };

  make({ ...base, name: 'Read', emoji: 'ion:book', color: '#7786E3', type: 'goal', metric: 'pages', target: 20, step: 5, unit: 'pages', schedule: EVERY_DAY }, (_d, i) =>
    i <= 22 ? 20 + Math.round(r() * 10) : r() < 0.7 ? Math.round(r() * 25) : null,
  );
  make({ ...base, name: 'Morning run', emoji: 'ion:walk', color: '#04A598', type: 'simple', schedule: { kind: 'days', days: [1, 2, 3, 4, 5] } }, (d) =>
    weekday(d) >= 1 && weekday(d) <= 5 && r() < 0.85 ? 1 : null,
  );
  make({ ...base, name: 'Drink water', emoji: 'ion:water', color: '#0B9BD6', type: 'goal', metric: 'glasses', target: 8, unit: 'glasses', schedule: EVERY_DAY }, () =>
    Math.round(4 + r() * 5),
  );
  make({ ...base, name: 'Screen time', emoji: 'ion:phone-portrait', color: '#D76963', type: 'goal', metric: 'minutes', target: 120, step: 15, unit: 'min', goal_dir: 'atMost', schedule: EVERY_DAY }, () =>
    Math.round(60 + r() * 100),
  );
  make({ ...base, name: 'Cycle', emoji: 'ion:bicycle', color: '#D17236', type: 'goal', metric: 'km', target: 60, step: 5, unit: 'km', schedule: { kind: 'total', period: 'week' } }, () =>
    r() < 0.4 ? Math.round(10 + r() * 20) : null,
  );
  make({ ...base, name: 'Meditate for ten minutes before bed every single night', emoji: '🧘', color: '#A377D3', type: 'simple', schedule: { kind: 'weekly', times: 3 } }, () =>
    r() < 0.5 ? 1 : null,
  );
}
