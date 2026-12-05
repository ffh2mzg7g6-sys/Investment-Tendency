/**
 * 저장소 인터페이스 (SPEC 14장 "저장소", PLAN 8장).
 * 모든 읽기·쓰기는 이 인터페이스를 거친다. 구현체(localStorage, 메모리, 이후 토스 저장소·Supabase)는 교체할 수 있다.
 */
import type { z } from "zod";

/** 저장 형식: 키마다 { schemaVersion, data } */
export interface StoredEnvelope {
  schemaVersion: number;
  data: unknown;
}

/** 버전 v의 데이터를 v + 1 형식으로 바꾼다. 바꿀 수 없으면 예외를 던진다(→ 해당 키 초기화) */
export type Migration = (data: unknown) => unknown;

export interface KeyDefinition<T> {
  /** 현재 스키마 버전 (1부터) */
  schemaVersion: number;
  /** 읽을 때 검증하는 Zod 스키마 */
  schema: z.ZodType<T>;
  /** 저장된 값이 없거나 복구하지 못했을 때 쓰는 값 */
  defaultValue: () => T;
  /** migrations[v]: 버전 v → v + 1. 빠진 단계가 있으면 복구하지 못한 것으로 본다 */
  migrations?: Readonly<Record<number, Migration>>;
}

export type KeyRegistry = Record<string, KeyDefinition<unknown>>;

export type ValueOf<D> = D extends KeyDefinition<infer T> ? T : never;

/** 앱이 쓰는 저장소. get은 항상 검증된 값(또는 기본값)을 돌려주고 예외를 던지지 않는다 */
export interface StorageService<R extends KeyRegistry> {
  get<K extends keyof R & string>(key: K): ValueOf<R[K]>;
  set<K extends keyof R & string>(key: K, value: ValueOf<R[K]>): void;
  remove(key: keyof R & string): void;
}

/** 문자열 키-값 저장 백엔드 (localStorage와 같은 모양) */
export interface KeyValueBackend {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export type RecoveryReason =
  /** JSON 파싱 실패 */
  | "CORRUPTED_JSON"
  /** { schemaVersion, data } 형식이 아님 */
  | "INVALID_ENVELOPE"
  /** 지원하지 않는 버전 (앱보다 새 버전, 또는 마이그레이션 단계 없음) */
  | "UNSUPPORTED_VERSION"
  /** 마이그레이션 함수가 실패함 */
  | "MIGRATION_FAILED"
  /** Zod 검증 실패 */
  | "SCHEMA_MISMATCH";

export interface RecoveryInfo {
  key: string;
  reason: RecoveryReason;
}
