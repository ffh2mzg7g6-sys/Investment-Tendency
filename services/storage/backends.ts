import type { KeyValueBackend } from "./types";

/** 메모리 백엔드. localStorage를 쓸 수 없는 환경(사파리 프라이빗, 서버 렌더링, 테스트)에서 쓴다 */
export function createMemoryBackend(initial: Record<string, string> = {}): KeyValueBackend & {
  dump(): Record<string, string>;
} {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
    dump: () => Object.fromEntries(map),
  };
}

/** 쓸 수 있으면 window.localStorage, 아니면 메모리 백엔드 */
export function detectBackend(): KeyValueBackend {
  try {
    if (typeof window === "undefined" || !window.localStorage) return createMemoryBackend();
    const probe = "it:__probe__";
    window.localStorage.setItem(probe, "1");
    window.localStorage.removeItem(probe);
    return window.localStorage;
  } catch {
    return createMemoryBackend();
  }
}
