import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { daysBetween, today } from './date';
import { logError } from './errorLog';
import { useStore } from './store';
import type { CheckIn, Habit } from './types';

interface Backup {
  app: 'habit-tracker';
  version: 1;
  exportedAt: string;
  habits: Habit[];
  checkIns: CheckIn[];
}

function backupJson() {
  const s = useStore.getState();
  const backup: Backup = {
    app: 'habit-tracker',
    version: 1,
    exportedAt: new Date().toISOString(),
    habits: Object.values(s.habits).filter((h) => !h.deleted),
    checkIns: Object.values(s.checkIns).filter((c) => c.logged || c.skipped || c.note || c.value > 0),
  };
  return JSON.stringify(backup, null, 2);
}

export async function exportBackup() {
  const file = new File(Paths.cache, `habits-backup-${today()}.json`);
  if (file.exists) file.delete();
  file.create();
  file.write(backupJson());
  await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: 'Save habit backup' });
}

/** Lets the user pick a backup file. Returns the parsed contents, or null if cancelled. */
export async function pickBackup(): Promise<{ habits: Habit[]; checkIns: CheckIn[] } | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: ['application/json', '*/*'], copyToCacheDirectory: true });
  if (result.canceled) return null;
  const text = await new File(result.assets[0].uri).text();
  const data = JSON.parse(text) as Partial<Backup>;
  if (data.app !== 'habit-tracker' || !Array.isArray(data.habits) || !Array.isArray(data.checkIns)) {
    throw new Error("This file isn't an Onit backup.");
  }
  const habits = data.habits.filter((h) => typeof h?.id === 'string' && typeof h?.name === 'string');
  const ids = new Set(habits.map((h) => h.id));
  const checkIns = data.checkIns.filter(
    (c) => ids.has(c?.habit_id) && /^\d{4}-\d{2}-\d{2}$/.test(c?.date) && typeof c?.value === 'number',
  );
  return { habits, checkIns };
}

// ---- Automatic weekly backup ------------------------------------------------
// The user picks a folder once (Android keeps the permission); a backup is written there
// when the app opens and the last one is a week old. The newest few are kept.

const AUTO_NAME = /onit-backup-(\d{4}-\d{2}-\d{2})\.json$/;
const KEEP = 8;

/** Ask for a folder, then back up into it straight away. Returns false if cancelled. */
export async function chooseBackupFolder(): Promise<boolean> {
  let dir: Directory;
  try {
    dir = await Directory.pickDirectoryAsync();
  } catch {
    return false; // cancelled
  }
  if (!dir?.uri) return false;
  useStore.getState().setSettings({ backupFolder: dir.uri });
  await writeAutoBackup();
  return true;
}

export function stopAutoBackup() {
  useStore.getState().setSettings({ backupFolder: undefined, lastAutoBackup: undefined });
}

/** Write today's backup into the chosen folder, replacing one from earlier today. */
export async function writeAutoBackup() {
  const uri = useStore.getState().settings.backupFolder;
  if (!uri) return;
  const dir = new Directory(uri);
  const date = today();
  const ours = dir
    .list()
    .filter((f): f is File => f instanceof File && AUTO_NAME.test(decodeURIComponent(f.uri)))
    .sort((a, b) => decodeURIComponent(a.uri).localeCompare(decodeURIComponent(b.uri)));
  for (const f of ours) if (decodeURIComponent(f.uri).endsWith(`onit-backup-${date}.json`)) f.delete();
  const file = dir.createFile(`onit-backup-${date}.json`, 'application/json');
  file.write(backupJson());
  useStore.getState().setSettings({ lastAutoBackup: date });
  // Keep the newest few; older ones only take up space.
  const old = ours.filter((f) => !decodeURIComponent(f.uri).endsWith(`onit-backup-${date}.json`));
  for (const f of old.slice(0, Math.max(0, old.length - (KEEP - 1)))) {
    try {
      f.delete();
    } catch {
      // Leave it; a stale backup does no harm.
    }
  }
}

/** Called when the app opens: back up if a folder is set and the last backup is a week old. */
export async function autoBackupIfDue() {
  const { backupFolder, lastAutoBackup } = useStore.getState().settings;
  if (!backupFolder) return;
  if (lastAutoBackup && daysBetween(lastAutoBackup, today()) < 7) return;
  try {
    await writeAutoBackup();
  } catch (e) {
    logError(e, { where: 'autoBackupIfDue' });
  }
}
