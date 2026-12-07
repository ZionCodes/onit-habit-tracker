import type { WidgetInfo, WidgetTaskHandlerProps } from 'react-native-android-widget';

import { today } from '@/lib/date';
import { logError } from '@/lib/errorLog';
import { isDone } from '@/lib/stats';
import { indexCheckIns, useStore } from '@/lib/store';
import { sync } from '@/lib/sync';
import { scheduleEveningCheckIn } from '@/lib/notifications';
import { refreshWidget } from './refresh';
import { HabitWidget, ProgressWidget } from './SmallWidgets';
import { TodayWidget } from './TodayWidget';

/** The widget can run while the app is closed, so load saved data first. */
async function ensureHydrated() {
  if (!useStore.persist.hasHydrated()) await useStore.persist.rehydrate();
}

/** Same rule as the app's check button: toggle yes/no habits, add one step to measurable ones. */
function toggle(habitId: string) {
  const s = useStore.getState();
  const habit = s.habits[habitId];
  if (!habit) return;
  const date = today();
  const value = indexCheckIns(s.checkIns).values[habitId]?.[date];
  if (habit.type === 'simple') {
    if (isDone(habit, value)) s.clearDay(habitId, date);
    else s.setValue(habitId, date, 1);
  } else {
    s.setValue(habitId, date, (value ?? 0) + habit.step);
  }
}

/** The widget's current look, whichever of the three widgets it is. */
export function renderFor(widgetInfo: WidgetInfo) {
  if (widgetInfo.widgetName === 'Progress') return ProgressWidget();
  if (widgetInfo.widgetName === 'Habit') return HabitWidget(widgetInfo.widgetId);
  return TodayWidget();
}

export async function widgetTaskHandler({ widgetInfo, widgetAction, clickAction, clickActionData, renderWidget }: WidgetTaskHandlerProps) {
  try {
    await ensureHydrated();
    if (widgetAction === 'WIDGET_DELETED') {
      // Forget which habit a removed "one habit" widget showed.
      const map = useStore.getState().settings.widgetHabits;
      if (widgetInfo.widgetName === 'Habit' && map?.[String(widgetInfo.widgetId)]) {
        const { [String(widgetInfo.widgetId)]: _gone, ...rest } = map;
        useStore.getState().setSettings({ widgetHabits: rest });
      }
      return;
    }
    if (widgetAction === 'WIDGET_CLICK' && clickAction === 'TOGGLE' && typeof clickActionData?.habitId === 'string') {
      toggle(clickActionData.habitId);
      scheduleEveningCheckIn().catch(() => {});
      renderWidget(renderFor(widgetInfo));
      // The other widgets show the same habit too.
      await refreshWidget().catch(() => {});
      // Push the change to Supabase, but don't hold the widget up for long if offline.
      await Promise.race([sync(), new Promise((r) => setTimeout(r, 8000))]);
      return;
    }
    renderWidget(renderFor(widgetInfo));
  } catch (e) {
    logError(e, { where: 'widgetTaskHandler', widgetAction, clickAction });
  }
}
