import { create } from 'zustand';

interface ToastState {
  id: number;
  message: string | null;
  actionLabel?: string;
  action?: () => void;
  show: (message: string, action?: { label: string; onPress: () => void }) => void;
  hide: () => void;
}

/** One toast at a time; a new one replaces the old. */
export const useToast = create<ToastState>((set) => ({
  id: 0,
  message: null,
  show: (message, action) =>
    set((s) => ({ id: s.id + 1, message, actionLabel: action?.label, action: action?.onPress })),
  hide: () => set({ message: null, action: undefined, actionLabel: undefined }),
}));

export const showToast = (message: string, action?: { label: string; onPress: () => void }) =>
  useToast.getState().show(message, action);
