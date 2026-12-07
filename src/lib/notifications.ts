import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { addDays, parseDate, today } from './date';
import { describeTarget, formatAmount } from './habits';
import { isDoneOn, isDue } from './stats';
import { indexCheckIns, useStore } from './store';
import type { Habit } from './types';

const CHANNEL = 'reminders';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

async function ensureChannel() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL, {
    name: 'Habit reminders',
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 200, 120, 200],
  });
}

// Done / Snooze buttons on reminders; taps are handled in reminderActions.ts.
export const ACTION_DONE = 'done';
export const ACTION_SNOOZE = 'snooze';
export const SNOOZE_MINUTES = 30;

export const categoryFor = (habitId: string) => `habit-${habitId}`;

/** One category per habit, so the Done button can say what it adds ("Add 5 pages"). */
export async function setReminderCategory(h: Habit) {
  const doneTitle = h.type === 'simple' ? 'Done' : `Add ${formatAmount(h.step)} ${h.unit}`.trim();
  await Notifications.setNotificationCategoryAsync(categoryFor(h.id), [
    { identifier: ACTION_DONE, buttonTitle: doneTitle, options: { opensAppToForeground: false } },
    { identifier: ACTION_SNOOZE, buttonTitle: `Snooze ${SNOOZE_MINUTES} min`, options: { opensAppToForeground: false } },
  ]);
}

let lastSignature = '';

export const EVENING_PREFIX = 'evening-';
export const SNOOZE_PREFIX = 'snooze-';

export async function requestReminderPermission(): Promise<boolean> {
  await ensureChannel();
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  const result = await Notifications.requestPermissionsAsync();
  lastSignature = ''; // force a reschedule now that permission may have changed
  return result.granted;
}

function bodyFor(h: Habit) {
  if (h.description) return h.description;
  if (h.schedule.kind === 'total') return `Goal: ${describeTarget(h)}`;
  if (h.type !== 'simple') return `Today's target: ${describeTarget(h)}`;
  return 'Time to check in';
}

/**
 * Replace all scheduled reminders: one per reminder time, only on the habit's scheduled days.
 * `pausedUntil` maps a habit id to the last day of its pause; a paused habit gets no
 * reminders, just one nudge on the morning it's back. Rescheduled whenever the app opens.
 */
export async function scheduleReminders(habits: Habit[], pausedUntil: Record<string, string> = {}) {
  if (Platform.OS === 'web') return;
  const active = habits.filter((h) => !h.deleted && !h.archived && h.reminders.length > 0);
  const signature = JSON.stringify(
    active.map((h) => [h.id, h.name, h.emoji, h.description, h.type, h.target, h.step, h.unit, h.schedule, h.reminders, pausedUntil[h.id]]),
  );
  if (signature === lastSignature) return;
  lastSignature = signature;

  // Replace the habit reminders; leave the evening check-in and any snoozed reminder alone.
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled
      .filter((n) => !n.identifier.startsWith(EVENING_PREFIX) && !n.identifier.startsWith(SNOOZE_PREFIX))
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
  );
  if (!active.length) return;
  const perm = await Notifications.getPermissionsAsync();
  if (!perm.granted) return;
  await ensureChannel();

  for (const h of active) {
    // Icon habits store "ion:<name>", which can't show in a notification; emoji habits keep their emoji.
    const title = h.emoji && !h.emoji.startsWith('ion:') ? `${h.emoji} ${h.name}` : h.name;
    // Done / Snooze buttons (see reminderActions.ts).
    await setReminderCategory(h).catch(() => {});
    const content = { title, body: bodyFor(h), data: { habitId: h.id }, categoryIdentifier: categoryFor(h.id) };
    const pauseEnd = pausedUntil[h.id];
    if (pauseEnd) {
      const [hour, minute] = h.reminders[0].split(':').map(Number);
      const back = parseDate(addDays(pauseEnd, 1));
      back.setHours(hour, minute, 0, 0);
      await Notifications.scheduleNotificationAsync({
        content: { ...content, body: 'Your pause is over. Back on today.' },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: back, channelId: CHANNEL },
      });
      continue;
    }
    // "N times a week" habits can be done any day, so they remind daily.
    const days = h.schedule.kind === 'days' ? h.schedule.days : [];
    for (const time of h.reminders) {
      const [hour, minute] = time.split(':').map(Number);
      if (days.length === 0 || days.length === 7) {
        await Notifications.scheduleNotificationAsync({
          content,
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute, channelId: CHANNEL },
        });
        continue;
      }
      for (const day of days) {
        await Notifications.scheduleNotificationAsync({
          content,
          // Weekly triggers number weekdays from 1 = Sunday.
          trigger: { type: Notifications.SchedulableTriggerInputTypes.WEEKLY, weekday: day + 1, hour, minute, channelId: CHANNEL },
        });
      }
    }
  }
}

// ---- Evening check-in -------------------------------------------------------
// One quiet notification at the chosen time, only if habits are still open, naming them.
// Re-run after every change (in the app, from the widget, or from a reminder's Done button).

function listNames(names: string[]) {
  if (names.length <= 2) return names.join(' and ');
  return `${names.slice(0, 2).join(', ')} and ${names.length - 2} more`;
}

export async function scheduleEveningCheckIn() {
  if (Platform.OS === 'web') return;
  await Promise.all(
    [`${EVENING_PREFIX}today`, `${EVENING_PREFIX}tomorrow`].map((id) => Notifications.cancelScheduledNotificationAsync(id).catch(() => {})),
  );
  const s = useStore.getState();
  const time = s.settings.eveningCheckIn;
  if (!time || !s.userId) return;
  const perm = await Notifications.getPermissionsAsync();
  if (!perm.granted) return;
  await ensureChannel();

  const { values, skips } = indexCheckIns(s.checkIns);
  const habits = Object.values(s.habits)
    .filter((h) => !h.deleted && !h.archived)
    .sort((a, b) => a.sort_order - b.sort_order);
  const weekStart = s.settings.weekStart;
  const open = (date: string) =>
    habits.filter((h) => {
      const v = values[h.id] ?? {};
      return isDue(h, v, date, weekStart, skips[h.id]) && !isDoneOn(h, v, date, weekStart);
    });
  const [hour, minute] = time.split(':').map(Number);

  // Today, if the time hasn't passed; tomorrow too, in case the app isn't opened again before then.
  for (const [offset, id] of [[0, 'today'], [1, 'tomorrow']] as const) {
    const date = addDays(today(), offset);
    const at = parseDate(date);
    at.setHours(hour, minute, 0, 0);
    if (at.getTime() <= Date.now()) continue;
    const left = open(date);
    if (!left.length) continue;
    await Notifications.scheduleNotificationAsync({
      identifier: `${EVENING_PREFIX}${id}`,
      content: {
        title: left.length === 1 ? '1 habit left today' : `${left.length} habits left today`,
        body: `${listNames(left.map((h) => h.name))} ${left.length === 1 ? 'is' : 'are'} still open.`,
        data: { habitId: left.length === 1 ? left[0].id : undefined },
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: CHANNEL },
    });
  }
}
