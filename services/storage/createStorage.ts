/**
 * 키별 schemaVersion·마이그레이션·Zod 검증을 처리하는 저장소 구현 (PLAN 8장).
 *
 * 읽기 순서: JSON 파싱 → 형식 확인 → 버전이 낮으면 마이그레이션 → Zod 검증.
 * 어느 단계든 실패하면 해당 키만 지우고 기본값을 돌려주며 onRecover를 부른다. 예외를 던지지 않는다.
 */
import type {
  KeyRegistry,
  KeyValueBackend,
  RecoveryInfo,
  RecoveryReason,
  StorageService,
  StoredEnvelope,
  ValueOf,
} from "./types";

export interface CreateStorageOptions {
  /** 실제 저장 키 앞에 붙인다 (기본 "it:") */
  prefix?: string;
  /** 손상된 키를 초기화했을 때 */
  onRecover?: (info: RecoveryInfo) => void;
}

type ReadOutcome = { ok: true; value: unknown; migrated: boolean } | { ok: false; reason: RecoveryReason };

function isEnvelope(value: unknown): value is StoredEnvelope {
  return (
    typeof value === "object" &&
    value !== null &&
    "schemaVersion" in value &&
    "data" in value &&
    Number.isInteger((value as StoredEnvelope).schemaVersion) &&
    (value as StoredEnvelope).schemaVersion >= 1
  );
}

export function createStorage<R extends KeyRegistry>(
  backend: KeyValueBackend,
  registry: R,
  options: CreateStorageOptions = {},
): StorageService<R> {
  const prefix = options.prefix ?? "it:";
  const fullKey = (key: string) => `${prefix}${key}`;

  function safeRemove(key: string) {
    try {
      backend.removeItem(fullKey(key));
    } catch {
      // 지우지 못해도 다음 읽기에서 다시 기본값으로 처리된다
    }
  }

  function readRaw(key: string): string | null {
    try {
      return backend.getItem(fullKey(key));
    } catch {
      return null;
    }
  }

  function decode(key: keyof R & string, raw: string): ReadOutcome {
    const def = registry[key]!;
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return { ok: false, reason: "CORRUPTED_JSON" };
    }
    if (!isEnvelope(parsed)) return { ok: false, reason: "INVALID_ENVELOPE" };

    let { schemaVersion: version, data } = parsed;
    if (version > def.schemaVersion) return { ok: false, reason: "UNSUPPORTED_VERSION" };
    const migrated = version < def.schemaVersion;
    while (version < def.schemaVersion) {
      const step = def.migrations?.[version];
      if (!step) return { ok: false, reason: "UNSUPPORTED_VERSION" };
      try {
        data = step(data);
      } catch {
        return { ok: false, reason: "MIGRATION_FAILED" };
      }
      version += 1;
    }

    const result = def.schema.safeParse(data);
    if (!result.success) return { ok: false, reason: "SCHEMA_MISMATCH" };
    return { ok: true, value: result.data, migrated };
  }

  function write(key: string, schemaVersion: number, data: unknown) {
    const envelope: StoredEnvelope = { schemaVersion, data };
    try {
      backend.setItem(fullKey(key), JSON.stringify(envelope));
    } catch (error) {
      // 용량 초과 등. 메모리 상태는 유지되므로 앱은 계속 동작한다
      console.warn(`[storage] ${key} 저장 실패`, error);
    }
  }

  return {
    get<K extends keyof R & string>(key: K): ValueOf<R[K]> {
      const def = registry[key];
      if (!def) throw new Error(`등록되지 않은 저장 키예요: ${key}`);
      const raw = readRaw(key);
      if (raw === null) return def.defaultValue() as ValueOf<R[K]>;

      const outcome = decode(key, raw);
      if (!outcome.ok) {
        safeRemove(key);
        options.onRecover?.({ key, reason: outcome.reason });
        return def.defaultValue() as ValueOf<R[K]>;
      }
      // 마이그레이션한 값은 새 버전으로 다시 저장해 둔다
      if (outcome.migrated) write(key, def.schemaVersion, outcome.value);
      return outcome.value as ValueOf<R[K]>;
    },

    set<K extends keyof R & string>(key: K, value: ValueOf<R[K]>): void {
      const def = registry[key];
      if (!def) throw new Error(`등록되지 않은 저장 키예요: ${key}`);
      const result = def.schema.safeParse(value);
      if (!result.success) {
        // 잘못된 값을 저장하면 다음 읽기에서 초기화되므로 아예 쓰지 않는다
        console.error(`[storage] ${key} 값이 스키마와 맞지 않아 저장하지 않았어요`, result.error);
        return;
      }
      write(key, def.schemaVersion, result.data);
    },

    remove(key) {
      safeRemove(key);
    },
  };
}
