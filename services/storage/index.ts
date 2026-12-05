/**
 * 앱 전역 저장소. 브라우저에서는 localStorage, 쓸 수 없으면 메모리 구현체를 쓴다.
 * 손상된 키를 초기화하면 recovery 알림을 보내고, 화면은 토스트로 안내한다.
 */
import { detectBackend } from "./backends";
import { createStorage } from "./createStorage";
import { appRegistry, type AppRegistry } from "./registry";
import type { RecoveryInfo, StorageService } from "./types";

export { createMemoryBackend, detectBackend } from "./backends";
export { createStorage, type CreateStorageOptions } from "./createStorage";
export { appRegistry, type AppRegistry, type AppStorageKey } from "./registry";
export type * from "./types";

export const RECOVERY_MESSAGE = "저장된 기록 일부를 복구하지 못했어요";

type RecoveryListener = (info: RecoveryInfo) => void;
const listeners = new Set<RecoveryListener>();
/** 화면이 구독하기 전에 생긴 알림 (앱 시작 직후 읽기) */
const pending: RecoveryInfo[] = [];

function notifyRecovery(info: RecoveryInfo) {
  console.warn(`[storage] ${info.key} 초기화: ${info.reason}`);
  if (listeners.size === 0) pending.push(info);
  listeners.forEach((l) => l(info));
}

/** 복구 알림 구독. 구독 전에 쌓인 알림도 바로 전달한다 */
export function subscribeRecovery(listener: RecoveryListener): () => void {
  listeners.add(listener);
  pending.splice(0).forEach((info) => listener(info));
  return () => {
    listeners.delete(listener);
  };
}

let instance: StorageService<AppRegistry> | null = null;

/** 첫 호출 때 백엔드를 고른다 (서버 렌더링 중에는 window가 없으므로 지연 생성) */
export function getStorage(): StorageService<AppRegistry> {
  if (!instance) {
    instance = createStorage(detectBackend(), appRegistry, { onRecover: notifyRecovery });
  }
  return instance;
}

/** 테스트용: 다른 구현체로 바꾼다 */
export function setStorageForTesting(storage: StorageService<AppRegistry> | null) {
  instance = storage;
}
