// Plain data with no imports, so the data layer (habits.ts) can use it without a cycle.

/**
 * Habit colors, in picker order: one lightness (OKLCH L 0.65, C 0.14) so no habit shouts,
 * hues ordered so neighbours stay apart under colour-vision deficiency. Validated with the
 * dataviz palette validator on both the dark (#16161D) and light (#FFFFFF) cards. Every
 * habit also has a name and icon, so colour is never the only identifier.
 */
export const HABIT_COLORS = [
  '#BF8105', // amber
  '#7786E3', // indigo
  '#D76963', // coral
  '#04A598', // teal
  '#A377D3', // violet
  '#D17236', // orange
  '#0B9BD6', // sky
  '#CD689B', // rose
  '#68A244', // green
];

/** The v1.1-1.5 colours, each mapped to its successor, so existing habits update in place. */
const LEGACY_COLORS: Record<string, string> = {
  '#F5B82E': '#BF8105',
  '#6F82F5': '#7786E3',
  '#EF5B5B': '#D76963',
  '#22B8A0': '#04A598',
  '#A46CF0': '#A377D3',
  '#F2803A': '#D17236',
  '#3AA6E8': '#0B9BD6',
  '#E0559A': '#CD689B',
  '#7CC243': '#68A244',
};

export function currentHabitColor(hex: string): string {
  return LEGACY_COLORS[hex.toUpperCase()] ?? hex;
}
