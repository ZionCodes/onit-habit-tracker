import * as Updates from 'expo-updates';
import { AppState } from 'react-native';

import { logError } from './errorLog';
import { showToast } from './toast';

let checking = false;

/**
 * Look for a newer published update and download it. When one is ready, offer a
 * restart; otherwise it applies automatically on the next launch.
 * Returns what happened, for the Settings screen.
 */
export async function checkForUpdate(announce = false): Promise<'none' | 'downloaded' | 'unavailable' | 'error'> {
  if (__DEV__ || !Updates.isEnabled || checking) return 'unavailable';
  checking = true;
  try {
    const result = await Updates.checkForUpdateAsync();
    if (!result.isAvailable) {
      if (announce) showToast("You're on the latest version");
      return 'none';
    }
    await Updates.fetchUpdateAsync();
    showToast('A new version is ready', { label: 'Restart', onPress: () => Updates.reloadAsync() });
    return 'downloaded';
  } catch (e) {
    // No connection is expected now and then; it just retries next time. Only log real failures.
    const offline = /failed to check|network|timed? ?out|unable to resolve|connect/i.test(e instanceof Error ? e.message : String(e));
    if (!offline) logError(e, { where: 'checkForUpdate' });
    if (announce) showToast("Couldn't check for updates. Try again when you're online.");
    return 'error';
  } finally {
    checking = false;
  }
}

/** Check at start-up and whenever the app comes back to the foreground. */
export function startUpdateChecks() {
  checkForUpdate();
  const sub = AppState.addEventListener('change', (s) => {
    if (s === 'active') checkForUpdate();
  });
  return () => sub.remove();
}

/** "1.2.0 · update Sep 29" style description of what's running. */
export function versionLabel(appVersion: string): string {
  if (!Updates.isEnabled || Updates.isEmbeddedLaunch || !Updates.createdAt) return `v${appVersion}`;
  const d = Updates.createdAt;
  return `v${appVersion}, updated ${d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;
}
