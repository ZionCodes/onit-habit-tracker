import { Platform } from 'react-native';
import { requestWidgetUpdate } from 'react-native-android-widget';

import { HabitWidget, ProgressWidget } from './SmallWidgets';
import { TodayWidget } from './TodayWidget';

/** Redraw every Onit widget on the home screen from the current store. */
export async function refreshWidget() {
  if (Platform.OS !== 'android') return;
  await Promise.all([
    requestWidgetUpdate({ widgetName: 'Today', renderWidget: () => TodayWidget() }),
    requestWidgetUpdate({ widgetName: 'Progress', renderWidget: () => ProgressWidget() }),
    requestWidgetUpdate({ widgetName: 'Habit', renderWidget: (info) => HabitWidget(info.widgetId) }),
  ]);
}
