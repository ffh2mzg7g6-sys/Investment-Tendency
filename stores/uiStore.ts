/**
 * 화면 상태 (저장하지 않음): 토스트, 마지막으로 머문 탭.
 */
import { create } from "zustand";

export interface ToastItem {
  id: number;
  message: string;
}

interface UiStore {
  toasts: ToastItem[];
  /** 플레이 화면 나가기 시 돌아갈 탭 경로 */
  lastTabPath: string | null;
  showToast(message: string): void;
  dismissToast(id: number): void;
  setLastTabPath(path: string): void;
}

let nextToastId = 1;

export const useUiStore = create<UiStore>()((set, get) => ({
  toasts: [],
  lastTabPath: null,

  showToast(message) {
    // 같은 문구가 이미 떠 있으면 다시 띄우지 않는다
    if (get().toasts.some((t) => t.message === message)) return;
    const id = nextToastId++;
    set({ toasts: [...get().toasts, { id, message }] });
  },

  dismissToast(id) {
    set({ toasts: get().toasts.filter((t) => t.id !== id) });
  },

  setLastTabPath(path) {
    if (get().lastTabPath !== path) set({ lastTabPath: path });
  },
}));
