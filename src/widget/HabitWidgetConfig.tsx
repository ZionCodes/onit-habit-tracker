// Opens when a "one habit" widget is added (or long-pressed and reconfigured): pick the habit.
// Runs in its own Android activity, outside the app's navigation, so it uses plain components.
import { useSyncExternalStore } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { WidgetConfigurationScreenProps } from 'react-native-android-widget';

import { useStore } from '@/lib/store';
import { R, S, useTheme } from '@/lib/theme';
import { HabitWidget } from './SmallWidgets';

export function HabitWidgetConfig({ widgetInfo, renderWidget, setResult }: WidgetConfigurationScreenProps) {
  const { c } = useTheme();
  const hydrated = useSyncExternalStore(useStore.persist.onFinishHydration, useStore.persist.hasHydrated);
  const habits = useStore((s) => s.habits);
  const signedIn = !!useStore((s) => s.userId);
  const list = Object.values(habits)
    .filter((h) => !h.deleted && !h.archived)
    .sort((a, b) => a.sort_order - b.sort_order);
  const current = useStore((s) => s.settings.widgetHabits?.[String(widgetInfo.widgetId)]);

  const pick = (habitId: string) => {
    const s = useStore.getState();
    s.setSettings({ widgetHabits: { ...s.settings.widgetHabits, [String(widgetInfo.widgetId)]: habitId } });
    renderWidget(HabitWidget(widgetInfo.widgetId));
    setResult('ok');
  };

  return (
    <View style={[styles.screen, { backgroundColor: c.bg }]}>
      <Text style={[styles.title, { color: c.text }]} accessibilityRole="header">
        Pick a habit
      </Text>
      <Text style={[styles.sub, { color: c.muted }]}>The widget shows it with a button to tick it off.</Text>
      <ScrollView contentContainerStyle={{ gap: S.sm, paddingVertical: S.lg }}>
        {!hydrated ? null : !signedIn || list.length === 0 ? (
          <Text style={[styles.sub, { color: c.muted }]}>
            {signedIn ? 'No habits yet. Add one in Onit first.' : 'Open Onit and sign in first.'}
          </Text>
        ) : (
          list.map((h) => (
            <Pressable
              key={h.id}
              onPress={() => pick(h.id)}
              accessibilityRole="button"
              accessibilityState={{ selected: h.id === current }}
              style={({ pressed }) => [
                styles.row,
                { backgroundColor: pressed ? c.cardAlt : c.card, borderColor: h.id === current ? c.accentInk : 'transparent' },
              ]}
            >
              <View style={[styles.dot, { backgroundColor: h.color }]} />
              <Text style={[styles.name, { color: c.text }]} numberOfLines={1}>
                {h.name}
              </Text>
            </Pressable>
          ))
        )}
      </ScrollView>
      <Pressable onPress={() => setResult('cancel')} accessibilityRole="button" style={[styles.cancel, { backgroundColor: c.cardAlt }]}>
        <Text style={[styles.name, { color: c.text, textAlign: 'center' }]}>Cancel</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, padding: S.xl, paddingTop: S.xxl * 2 },
  title: { fontSize: 28, fontWeight: '800' },
  sub: { fontSize: 15, marginTop: S.xs, lineHeight: 21 },
  row: { flexDirection: 'row', alignItems: 'center', gap: S.md, padding: S.lg, borderRadius: R.card, borderWidth: 2, minHeight: 56 },
  dot: { width: 14, height: 14, borderRadius: 7 },
  name: { fontSize: 17, fontWeight: '600', flexShrink: 1 },
  cancel: { borderRadius: R.pill, minHeight: 52, justifyContent: 'center' },
});
