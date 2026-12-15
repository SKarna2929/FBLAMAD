import { AccessibilityInfo } from 'react-native';
import { create } from 'zustand';

/**
 * One transient message at a time, optionally with an action — used for the 5-second "Undo"
 * after destructive actions and for quiet confirmations ("Saved", "Copied").
 */
export interface Toast {
  id: number;
  message: string;
  tone: 'info' | 'success' | 'error';
  actionLabel?: string;
  onAction?: () => void;
}

interface ToastState {
  toast: Toast | null;
  show: (message: string, opts?: { tone?: Toast['tone']; actionLabel?: string; onAction?: () => void; durationMs?: number }) => void;
  hide: (id?: number) => void;
  /** Extra room under toasts while a screen has floating controls at the bottom (so a toast never covers them). */
  lift: number;
  setLift: (px: number) => void;
}

let timer: ReturnType<typeof setTimeout> | null = null;
/** Kept up to date from the OS, so toasts can stay longer for screen-reader users. */
let screenReaderOn = false;
AccessibilityInfo.isScreenReaderEnabled()
  .then((on) => (screenReaderOn = on))
  .catch(() => undefined);
AccessibilityInfo.addEventListener('screenReaderChanged', (on) => (screenReaderOn = on));
let seq = 0;

export const useToastStore = create<ToastState>((set, get) => ({
  toast: null,
  lift: 0,
  setLift: (px) => set({ lift: px }),
  show: (message, opts = {}) => {
    const id = ++seq;
    if (timer) clearTimeout(timer);
    set({ toast: { id, message, tone: opts.tone ?? 'info', actionLabel: opts.actionLabel, onAction: opts.onAction } });
    // Long enough to read (and to reach an Undo button); twice as long with a screen reader on.
    const base = opts.durationMs ?? (opts.actionLabel ? 10000 : 4500);
    timer = setTimeout(() => get().hide(id), screenReaderOn ? base * 2 : base);
  },
  hide: (id) => {
    if (id == null || get().toast?.id === id) set({ toast: null });
  },
}));

export const toast = (message: string, opts?: Parameters<ToastState['show']>[1]) => useToastStore.getState().show(message, opts);
