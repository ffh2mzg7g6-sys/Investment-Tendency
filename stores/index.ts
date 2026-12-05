import { useHistoryStore } from "./historyStore";
import { useTestStore } from "./testStore";
import { useUserStore } from "./userStore";

export { findDiagnosis, selectLatestDiagnosis, useHistoryStore } from "./historyStore";
export { REVEAL_LOCK_MS, useTestStore, type TestErrorCode } from "./testStore";
export { useUiStore, type ToastItem } from "./uiStore";
export { useUserStore } from "./userStore";

/** 저장소에서 모든 스토어를 한 번 읽는다. 기록(history)을 먼저 읽어야 테스트 시작 시 직전 진단을 안다 */
export function hydrateStores() {
  useUserStore.getState().hydrate();
  useHistoryStore.getState().hydrate();
  useTestStore.getState().hydrate();
}
