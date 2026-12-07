// Custom entry: start Expo Router, and register the background handlers that run while
// the app is closed: the home-screen widgets and the reminder notification buttons.
import 'expo-router/entry';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { registerWidgetConfigurationScreen, registerWidgetTaskHandler } from 'react-native-android-widget';

import { handleReminderAction } from './src/lib/reminderActions';
import { HabitWidgetConfig } from './src/widget/HabitWidgetConfig';
import { widgetTaskHandler } from './src/widget/handler';

registerWidgetTaskHandler(widgetTaskHandler);
registerWidgetConfigurationScreen(HabitWidgetConfig);

// Android runs this task when a reminder's Done or Snooze button is tapped with the app closed.
const REMINDER_ACTION_TASK = 'onit-reminder-action';
TaskManager.defineTask<Notifications.NotificationTaskPayload>(REMINDER_ACTION_TASK, async ({ data, error }) => {
  if (error || !data || !('actionIdentifier' in data)) return;
  await handleReminderAction(data);
});
Notifications.registerTaskAsync(REMINDER_ACTION_TASK).catch(() => {});
