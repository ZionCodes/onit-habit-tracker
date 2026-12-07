// "Done" and "Snooze" buttons on reminder notifications. Taps are handled by a background
// task (registered in index.ts) when the app is closed, or by a listener when it's open.
import * as Notifications from 'expo-notifications';

import { today } from './date';
import { logError } from './errorLog';
import { isDone } from './stats';
import { indexCheckIns, useStore } from './store';
import { sync } from './sync';
import { refreshWidget } from '@/widget/refresh';
import { ACTION_DONE, ACTION_SNOOZE, categoryFor, scheduleEveningCheckIn, SNOOZE_MINUTES, SNOOZE_PREFIX } from './notifications';

export function isReminderAction(actionIdentifier: string) {
  return actionIdentifier === ACTION_DONE || actionIdentifier === ACTION_SNOOZE;
}

/** Apply a Done or Snooze tap. Safe to call while the app is closed. */
export async function handleReminderAction(response: Notifications.NotificationResponse) {
  const { actionIdentifier, notification } = response;
  if (!isReminderAction(actionIdentifier)) return;
  try {
    const content = notification.request.content;
    const habitId = content.data?.habitId;
    await Notifications.dismissNotificationAsync(notification.request.identifier).catch(() => {});
    if (typeof habitId !== 'string') return;

    if (actionIdentifier === ACTION_SNOOZE) {
      await Notifications.scheduleNotificationAsync({
        // The prefix keeps the snooze when reminders are rescheduled.
        identifier: `${SNOOZE_PREFIX}${habitId}-${Date.now()}`,
        content: { title: content.title ?? '', body: content.body ?? '', data: content.data, categoryIdentifier: categoryFor(habitId) },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: new Date(Date.now() + SNOOZE_MINUTES * 60_000),
          channelId: 'reminders',
        },
      });
      return;
    }

    if (!useStore.persist.hasHydrated()) await useStore.persist.rehydrate();
    const s = useStore.getState();
    const habit = s.habits[habitId];
    if (!habit || habit.deleted) return;
    const date = today();
    const value = indexCheckIns(s.checkIns).values[habitId]?.[date];
    // Same rule as the check button: tick a yes/no habit (never untick), add one step to an amount.
    if (habit.type === 'simple') {
      if (!isDone(habit, value)) s.setValue(habitId, date, 1);
    } else {
      s.setValue(habitId, date, (value ?? 0) + habit.step);
    }
    await refreshWidget().catch(() => {});
    await scheduleEveningCheckIn().catch(() => {});
    // Push the change, but don't keep the phone busy for long when offline.
    await Promise.race([sync(), new Promise((r) => setTimeout(r, 8000))]);
  } catch (e) {
    logError(e, { where: 'handleReminderAction', actionIdentifier });
  }
}
