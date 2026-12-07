import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Card, Group, Row, SectionTitle, Segmented, T } from '@/components/ui';
import { chooseBackupFolder, exportBackup, pickBackup, stopAutoBackup, writeAutoBackup } from '@/lib/backup';
import { formatShort } from '@/lib/date';
import { requestReminderPermission } from '@/lib/notifications';
import { showToast } from '@/lib/toast';
import { useHabitList, useStore } from '@/lib/store';
import { supabase } from '@/lib/supabase';
import { getSyncError, onSyncStatus, sync } from '@/lib/sync';
import { DEFAULT_PALETTE, PALETTES, R, S, useTheme, type PaletteKey } from '@/lib/theme';
import { checkForUpdate, versionLabel } from '@/lib/updates';
import { loadSampleHabits } from '@/lib/devSeed';

function timeAgo(iso: string | null) {
  if (!iso) return 'Never';
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs} h ago`;
  return new Date(iso).toLocaleDateString();
}

export default function SettingsScreen() {
  const { c, scheme } = useTheme();
  const settings = useStore((s) => s.settings);
  const setSettings = useStore((s) => s.setSettings);
  const lastSyncedAt = useStore((s) => s.lastSyncedAt);
  const pending = useStore((s) => Object.keys(s.dirtyHabits).length + Object.keys(s.dirtyCheckIns).length);
  const archivedCount = useHabitList('archived').length;
  const [email, setEmail] = useState<string>('');
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState(getSyncError());
  const offline = !!syncError && /network|fetch|timed? ?out|internet|connect/i.test(syncError);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setEmail(data.user?.email ?? ''));
    const off = onSyncStatus(() => setSyncError(getSyncError()));
    return () => {
      off();
    };
  }, []);

  const syncNow = async () => {
    setSyncing(true);
    await sync();
    setSyncing(false);
  };

  const doExport = async () => {
    try {
      await exportBackup();
    } catch (e) {
      Alert.alert('Export failed', e instanceof Error ? e.message : String(e));
    }
  };

  const [pickingCheckIn, setPickingCheckIn] = useState(false);
  const eveningCheckIn = async () => {
    const pick = async () => {
      if (!(await requestReminderPermission())) {
        Alert.alert('Notifications are off', 'To get the evening check-in, allow notifications for Onit in your phone settings.');
        return;
      }
      if (Platform.OS === 'android') setPickingCheckIn(true);
      else setSettings({ eveningCheckIn: settings.eveningCheckIn ?? '20:00' });
    };
    if (!settings.eveningCheckIn) return pick();
    Alert.alert(
      'Evening check-in',
      `At ${settings.eveningCheckIn}, if any habits are still open, Onit sends one notification naming them.`,
      [
        { text: 'Turn off', style: 'destructive', onPress: () => setSettings({ eveningCheckIn: undefined }) },
        { text: 'Change time', onPress: pick },
      ],
      { cancelable: true },
    );
  };

  const autoBackup = async () => {
    const fail = (e: unknown) => Alert.alert("Couldn't back up", e instanceof Error ? e.message : String(e));
    if (!settings.backupFolder) {
      try {
        // Success is news, not a decision: a toast, not an alert to dismiss.
        if (await chooseBackupFolder()) showToast('Automatic backup is on. First backup saved.');
      } catch (e) {
        fail(e);
      }
      return;
    }
    // Android shows at most three buttons; tapping outside closes the dialog.
    Alert.alert(
      'Automatic backup',
      'A backup file is saved to your chosen folder once a week. The newest 8 are kept.',
      [
        { text: 'Turn off', style: 'destructive', onPress: stopAutoBackup },
        { text: 'Change folder', onPress: () => chooseBackupFolder().catch(fail) },
        { text: 'Back up now', onPress: () => writeAutoBackup().then(() => showToast('Backup saved'), fail) },
      ],
      { cancelable: true },
    );
  };

  const doImport = async () => {
    try {
      const data = await pickBackup();
      if (!data) return;
      Alert.alert(
        'Import backup?',
        `This adds ${data.habits.length} habits and ${data.checkIns.length} check-ins. Habits that already exist are replaced by the backup's version.`,
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Import', onPress: () => useStore.getState().importBackup(data.habits, data.checkIns) },
        ],
      );
    } catch (e) {
      Alert.alert('Import failed', e instanceof Error ? e.message : String(e));
    }
  };

  const signOut = () => {
    const warn = pending > 0 ? `\n\n${pending} unsynced ${pending === 1 ? 'change' : 'changes'} on this phone will be lost. Go online and tap Sync now first to keep them.` : '';
    Alert.alert('Sign out?', `Your habits stay safe in your account.${warn}`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign out',
        style: 'destructive',
        onPress: async () => {
          await Notifications.cancelAllScheduledNotificationsAsync().catch(() => {});
          await supabase.auth.signOut();
          useStore.getState().signOutReset();
        },
      },
    ]);
  };

  const syncStatus = syncing
    ? 'Syncing…'
    : offline
      ? 'Offline'
      : syncError
        ? "Didn't sync. Tap to retry"
      : pending > 0
        ? `${pending} pending`
        : timeAgo(lastSyncedAt);

  return (
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={{ paddingTop: S.md, paddingHorizontal: S.lg, paddingBottom: S.xxl * 2 }}>
      <T variant="largeTitle" accessibilityRole="header">
        Settings
      </T>

      <SectionTitle>Appearance</SectionTitle>
      <Card style={{ gap: S.lg }}>
        <View style={{ gap: S.sm }}>
          <T variant="footnote" muted>
            Theme
          </T>
          <Segmented
            options={[
              { label: 'System', value: 'system' },
              { label: 'Dark', value: 'dark' },
              { label: 'Light', value: 'light' },
            ]}
            value={settings.theme}
            onChange={(theme) => setSettings({ theme })}
          />
        </View>
        <View style={{ gap: S.sm }}>
          <T variant="footnote" muted>
            Colours
          </T>
          <View style={styles.palettes} accessibilityRole="radiogroup">
            {(Object.keys(PALETTES) as PaletteKey[]).map((key) => {
              const p = PALETTES[key][scheme];
              const on = (settings.palette ?? DEFAULT_PALETTE) === key;
              return (
                <Pressable
                  key={key}
                  onPress={() => setSettings({ palette: key })}
                  accessibilityRole="radio"
                  accessibilityLabel={`${PALETTES[key].label} colours`}
                  accessibilityState={{ selected: on }}
                  style={styles.paletteItem}
                >
                  <View style={[styles.swatch, { backgroundColor: p.bg, borderColor: on ? c.accentInk : c.border }]}>
                    <View style={[styles.swatchCard, { backgroundColor: p.card }]} />
                    <View style={[styles.swatchDot, { backgroundColor: p.accent }]} />
                  </View>
                  <T variant="caption" weight={on ? 'semibold' : 'regular'} muted={!on} numberOfLines={1}>
                    {PALETTES[key].label}
                  </T>
                </Pressable>
              );
            })}
          </View>
        </View>
        <View style={{ gap: S.sm }}>
          <T variant="footnote" muted>
            Habit card style
          </T>
          <Segmented
            options={[
              { label: 'With history', value: 'detailed' },
              { label: 'Compact', value: 'minimal' },
            ]}
            value={settings.view}
            onChange={(view) => setSettings({ view })}
          />
        </View>
        <View style={{ gap: S.sm }}>
          <T variant="footnote" muted>
            Today list
          </T>
          <Segmented
            options={[
              { label: 'My order', value: 'order' },
              { label: 'By time of day', value: 'time' },
            ]}
            value={settings.groupByTime ? 'time' : 'order'}
            onChange={(v) => setSettings({ groupByTime: v === 'time' })}
          />
          {settings.groupByTime ? (
            <T variant="caption" muted>
              Morning, afternoon and evening, from each habit&apos;s first reminder. Habits without one go under Any time.
            </T>
          ) : null}
        </View>
        <View style={{ gap: S.sm }}>
          <T variant="footnote" muted>
            Finished habits
          </T>
          <Segmented
            options={[
              { label: 'Move down', value: 'sink' },
              { label: 'Stay in place', value: 'stay' },
            ]}
            value={settings.sinkDone === false ? 'stay' : 'sink'}
            onChange={(v) => setSettings({ sinkDone: v === 'sink' })}
          />
        </View>
        <View style={{ gap: S.sm }}>
          <T variant="footnote" muted>
            Week starts on
          </T>
          <Segmented
            options={[
              { label: 'Monday', value: 1 },
              { label: 'Sunday', value: 0 },
            ]}
            value={settings.weekStart}
            onChange={(weekStart) => setSettings({ weekStart })}
          />
        </View>
      </Card>

      <SectionTitle>Habits</SectionTitle>
      <Group>
        <Row
          icon="moon"
          iconColor={c.muted}
          label="Evening check-in"
          value={settings.eveningCheckIn ?? 'Off'}
          onPress={eveningCheckIn}
        />
        <Row icon="archive" iconColor={c.muted} label="Archived habits" value={String(archivedCount)} onPress={() => router.push('/archived')} last />
      </Group>
      <T variant="caption" muted style={styles.note}>
        The evening check-in is one notification, only on days something is still open.
      </T>
      {pickingCheckIn ? (
        <DateTimePicker
          mode="time"
          value={checkInDate(settings.eveningCheckIn)}
          onValueChange={(_e, d) => {
            setPickingCheckIn(false);
            setSettings({ eveningCheckIn: `${pad(d.getHours())}:${pad(d.getMinutes())}` });
          }}
          onDismiss={() => setPickingCheckIn(false)}
        />
      ) : null}

      <SectionTitle>Data</SectionTitle>
      <Group>
        <Row icon={offline ? 'cloud-offline' : 'cloud-done'} iconColor={c.muted} label="Sync now" value={syncStatus} onPress={syncNow} />
        <Row
          icon="time"
          iconColor={c.muted}
          label="Automatic backup"
          value={settings.backupFolder ? (settings.lastAutoBackup ? `Weekly, last ${formatShort(settings.lastAutoBackup).split(', ')[1]}` : 'Weekly') : 'Off'}
          onPress={autoBackup}
        />
        <Row icon="download" iconColor={c.muted} label="Export backup file" onPress={doExport} />
        <Row icon="push" iconColor={c.muted} label="Import backup" onPress={doImport} last />
      </Group>
      {syncError ? (
        <T variant="caption" color={offline ? c.muted : c.danger} style={styles.note}>
          {offline ? "You're offline. Changes are saved on this phone and will sync when you're back online." : syncError}
        </T>
      ) : null}

      <SectionTitle>Account</SectionTitle>
      <Group>
        <Row icon="person" iconColor={c.muted} label={email || 'Signed in'} />
        <Row icon="key" iconColor={c.muted} label="Change password" onPress={() => router.push('/reset-password')} />
        <Row icon="log-out" label="Sign out" onPress={signOut} danger last />
      </Group>

      <SectionTitle>App</SectionTitle>
      <Group>
        <Row
          icon="refresh"
          iconColor={c.muted}
          label="Check for updates"
          value={versionLabel(Constants.expoConfig?.version ?? '1.0.0')}
          onPress={() => checkForUpdate(true)}
          last
        />
      </Group>

      {__DEV__ ? (
        <>
          <SectionTitle>Developer</SectionTitle>
          <Group>
            <Row icon="flask" label="Load sample habits" onPress={loadSampleHabits} last />
          </Group>
        </>
      ) : null}
    </ScrollView>
  );
}

const pad = (n: number) => String(n).padStart(2, '0');

/** The picker starts at the saved time, or 8 pm. */
function checkInDate(time: string | undefined) {
  const [h, m] = (time ?? '20:00').split(':').map(Number);
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d;
}

const styles = StyleSheet.create({
  // Four to a row, so new colour schemes wrap instead of crowding narrow phones.
  palettes: { flexDirection: 'row', flexWrap: 'wrap', rowGap: S.md },
  paletteItem: { alignItems: 'center', gap: S.xs, width: '25%' },
  swatch: { width: 52, height: 52, borderRadius: R.input, borderWidth: 2, padding: 6, justifyContent: 'flex-end', overflow: 'hidden' },
  swatchCard: { height: 14, borderRadius: 4 },
  swatchDot: { position: 'absolute', top: 7, right: 7, width: 14, height: 14, borderRadius: 7 },
  note: { marginTop: S.sm, marginLeft: S.xs },
});
