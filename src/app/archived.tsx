import { Alert, ScrollView, StyleSheet, View } from 'react-native';

import { DotMark } from '@/components/DotMark';
import { HabitIcon } from '@/components/HabitIcon';
import { Group, IconButton, T } from '@/components/ui';
import { deleteHabitWithUndo, setArchivedWithUndo } from '@/lib/habitActions';
import { useHabitList } from '@/lib/store';
import { S, useTheme } from '@/lib/theme';

export default function Archived() {
  const { c } = useTheme();
  const habits = useHabitList('archived');

  const remove = (id: string, name: string) =>
    Alert.alert(`Delete "${name}"?`, 'This removes the habit and all its check-ins from every device. You can undo for a few seconds afterwards.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => deleteHabitWithUndo(id) },
    ]);

  if (habits.length === 0) {
    return (
      <View style={[styles.empty, { backgroundColor: c.bg }]}>
        <DotMark size={72} />
        <T variant="headline" style={{ marginTop: S.xl }}>
          No archived habits
        </T>
        <T variant="callout" muted style={styles.emptyText}>
          Archive a habit from its edit screen to hide it from Today. It keeps its history.
        </T>
      </View>
    );
  }

  return (
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={{ padding: S.lg }} contentInsetAdjustmentBehavior="automatic">
      <T variant="footnote" muted style={{ marginBottom: S.md, marginLeft: S.xs }}>
        Archived habits are hidden from Today but keep their history.
      </T>
      <Group>
        {habits.map((h, i) => (
          <View key={h.id} style={styles.row}>
            <HabitIcon habit={h} size={36} />
            <View style={[styles.body, i < habits.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.border }]}>
              <T variant="body" style={{ flex: 1 }} numberOfLines={1}>
                {h.name}
              </T>
              <IconButton name="arrow-undo" label={`Restore ${h.name}`} onPress={() => setArchivedWithUndo(h.id, false)} />
              <IconButton name="trash" label={`Delete ${h.name}`} color={c.danger} onPress={() => remove(h.id, h.name)} />
            </View>
          </View>
        ))}
      </Group>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: S.md, paddingLeft: S.lg },
  body: { flex: 1, flexDirection: 'row', alignItems: 'center', minHeight: 60, paddingRight: S.sm },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: S.xxl },
  emptyText: { marginTop: S.sm, textAlign: 'center', maxWidth: 300 },
});
