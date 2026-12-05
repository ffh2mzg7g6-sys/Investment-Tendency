"use client";

import { useSyncExternalStore } from "react";
import { kstDaySerial } from "@/utils/date";

const noopSubscribe = () => () => {};

/**
 * 오늘(KST) 날짜 일련번호. 정적 HTML 생성 시에는 null이고 브라우저에서만 값이 생긴다.
 * 렌더 중에 시계를 직접 읽지 않도록 외부 저장소처럼 다룬다.
 */
export function useKstDay(): number | null {
  return useSyncExternalStore(
    noopSubscribe,
    () => kstDaySerial(new Date()),
    () => null,
  );
}
