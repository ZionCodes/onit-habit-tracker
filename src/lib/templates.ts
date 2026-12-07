import type { HabitType } from './types';

/** One-tap starting points shown on the empty Today screen. Opens the editor prefilled. */
export interface HabitTemplate {
  key: string;
  label: string;
  name: string;
  icon: string;
  color: string;
  type: HabitType;
  metric?: string;
  target?: number;
  step?: number;
  unit?: string;
  goal_dir?: 'atLeast' | 'atMost';
}

export const TEMPLATES: HabitTemplate[] = [
  { key: 'read', label: 'Read', name: 'Read', icon: 'ion:book', color: '#7786E3', type: 'goal', metric: 'pages', target: 20, step: 5, unit: 'pages' },
  { key: 'water', label: 'Drink water', name: 'Drink water', icon: 'ion:water', color: '#0B9BD6', type: 'goal', metric: 'glasses', target: 8, step: 1, unit: 'glasses' },
  { key: 'walk', label: 'Walk', name: 'Walk', icon: 'ion:footsteps', color: '#68A244', type: 'goal', metric: 'steps', target: 10000, step: 1000, unit: 'steps' },
  { key: 'meditate', label: 'Meditate', name: 'Meditate', icon: 'ion:leaf', color: '#04A598', type: 'simple' },
  { key: 'screen', label: 'Less screen time', name: 'Screen time', icon: 'ion:phone-portrait', color: '#D76963', type: 'goal', metric: 'minutes', target: 120, step: 15, unit: 'min', goal_dir: 'atMost' },
  { key: 'sleep', label: 'Sleep by 11', name: 'In bed by 11pm', icon: 'ion:moon', color: '#A377D3', type: 'simple' },
];

export const templateFor = (key?: string) => TEMPLATES.find((t) => t.key === key);
