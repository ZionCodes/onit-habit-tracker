import Constants from 'expo-constants';
import * as Updates from 'expo-updates';
import { Platform } from 'react-native';

import { supabase } from './supabase';

let recent = 0;

/**
 * Report an error to the `error_logs` table in Supabase (readable in the dashboard's
 * Table Editor). Never throws; at most 10 reports a minute so a loop can't flood it.
 */
export function logError(error: unknown, context: Record<string, unknown> = {}, fatal = false) {
  if (recent >= 10) return;
  recent++;
  setTimeout(() => recent--, 60_000);

  const err = error instanceof Error ? error : new Error(String(error));
  if (__DEV__) console.warn('[logError]', err, context);
  supabase
    .from('error_logs')
    .insert({
      app_version: Constants.expoConfig?.version ?? '',
      update_id: Updates.updateId ?? 'embedded',
      platform: `${Platform.OS} ${Platform.Version}`,
      fatal,
      message: err.message.slice(0, 1000),
      stack: (err.stack ?? '').slice(0, 4000),
      context,
    })
    .then(
      () => {},
      () => {},
    );
}

/** Catch errors that escape React (in timers, promises, native callbacks). */
export function installGlobalErrorHandler() {
  const g = globalThis as unknown as {
    ErrorUtils?: {
      getGlobalHandler: () => (error: unknown, isFatal?: boolean) => void;
      setGlobalHandler: (fn: (error: unknown, isFatal?: boolean) => void) => void;
    };
  };
  const utils = g.ErrorUtils;
  if (!utils) return;
  const previous = utils.getGlobalHandler();
  utils.setGlobalHandler((error, isFatal) => {
    logError(error, { source: 'global' }, !!isFatal);
    previous(error, isFatal);
  });
}
