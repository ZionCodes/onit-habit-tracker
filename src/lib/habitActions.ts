import { showToast } from './toast';
import { useStore } from './store';

/** Delete a habit, offering Undo (which also brings back its history). */
export function deleteHabitWithUndo(id: string) {
  const store = useStore.getState();
  const habit = store.habits[id];
  if (!habit) return;
  const history = Object.values(store.checkIns).filter((c) => c.habit_id === id);
  store.deleteHabit(id);
  showToast(`${habit.name} deleted`, {
    label: 'Undo',
    onPress: () => useStore.getState().restoreHabit(habit, history),
  });
}

/** Archive or unarchive a habit, offering Undo. */
export function setArchivedWithUndo(id: string, archived: boolean) {
  const store = useStore.getState();
  const habit = store.habits[id];
  if (!habit) return;
  store.setArchived(id, archived);
  showToast(`${habit.name} ${archived ? 'archived' : 'restored'}`, {
    label: 'Undo',
    onPress: () => useStore.getState().setArchived(id, !archived),
  });
}
