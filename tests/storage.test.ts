import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import {
  appRegistry,
  createMemoryBackend,
  createStorage,
  type KeyDefinition,
  type RecoveryInfo,
} from "@/services/storage";
import type { DiagnosisSession } from "@/types/session";

function setup(initial: Record<string, string> = {}) {
  const backend = createMemoryBackend(initial);
  const recovered: RecoveryInfo[] = [];
  const storage = createStorage(backend, appRegistry, { onRecover: (info) => recovered.push(info) });
  return { backend, storage, recovered };
}

const validSession: DiagnosisSession = {
  sessionId: "s1",
  mode: "diagnosis",
  startedAt: "2026-12-05T00:00:00.000Z",
  rounds: [1, 2, 3, 4].map((round) => ({ round, scenarioId: `dx-${round}`, scenarioVersion: 1, seed: 42 })),
  progress: [1, 2, 3, 4].map(() => ({ guideAcknowledged: true, trades: [] })),
  roundIndex: 0,
};

describe("services/storage (SPEC 14장)", () => {
  it("값이 없으면 기본값을 돌려준다", () => {
    const { storage, recovered } = setup();
    expect(storage.get("user")).toEqual({ nickname: null, onboardingCompleted: false });
    expect(storage.get("activeSession")).toBeNull();
    expect(storage.get("diagnoses")).toEqual([]);
    expect(recovered).toEqual([]);
  });

  it("schemaVersion을 붙여 저장하고 다시 읽는다", () => {
    const { storage, backend } = setup();
    storage.set("user", { nickname: "투자자", onboardingCompleted: true });
    expect(JSON.parse(backend.dump()["it:user"]!)).toEqual({
      schemaVersion: 1,
      data: { nickname: "투자자", onboardingCompleted: true },
    });
    expect(storage.get("user")).toEqual({ nickname: "투자자", onboardingCompleted: true });
    storage.set("activeSession", validSession);
    expect(storage.get("activeSession")).toEqual(validSession);
    storage.remove("activeSession");
    expect(storage.get("activeSession")).toBeNull();
  });

  it("손상된 JSON: 해당 키만 지우고 기본값, 다른 키는 그대로", () => {
    const user = JSON.stringify({ schemaVersion: 1, data: { nickname: "a", onboardingCompleted: true } });
    const { storage, backend, recovered } = setup({ "it:user": user, "it:activeSession": "{not json" });
    expect(() => storage.get("activeSession")).not.toThrow();
    expect(storage.get("activeSession")).toBeNull();
    expect(recovered).toEqual([{ key: "activeSession", reason: "CORRUPTED_JSON" }]);
    expect(backend.dump()["it:activeSession"]).toBeUndefined();
    expect(backend.dump()["it:user"]).toBe(user);
    expect(storage.get("user").onboardingCompleted).toBe(true);
  });

  it.each([
    ["형식이 아님", JSON.stringify({ nickname: "a" }), "INVALID_ENVELOPE"],
    ["null", "null", "INVALID_ENVELOPE"],
    ["스키마 불일치", JSON.stringify({ schemaVersion: 1, data: { nickname: 3 } }), "SCHEMA_MISMATCH"],
    ["앱보다 새 버전", JSON.stringify({ schemaVersion: 99, data: {} }), "UNSUPPORTED_VERSION"],
    ["마이그레이션 없는 이전 버전", JSON.stringify({ schemaVersion: 0, data: {} }), "INVALID_ENVELOPE"],
  ])("%s → 초기화 후 안내", (_label, raw, reason) => {
    const { storage, recovered } = setup({ "it:user": raw });
    expect(storage.get("user")).toEqual({ nickname: null, onboardingCompleted: false });
    expect(recovered).toEqual([{ key: "user", reason }]);
  });

  it("일부 필드가 망가진 진단 세션은 초기화한다", () => {
    const broken = { ...validSession, roundIndex: 9 };
    const { storage, recovered } = setup({
      "it:activeSession": JSON.stringify({ schemaVersion: 1, data: broken }),
    });
    expect(storage.get("activeSession")).toBeNull();
    expect(recovered[0]?.reason).toBe("SCHEMA_MISMATCH");
  });

  it("backend가 예외를 던져도 앱이 죽지 않는다", () => {
    const failing = {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
      removeItem: () => {
        throw new Error("SecurityError");
      },
    };
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const storage = createStorage(failing, appRegistry);
    expect(storage.get("user")).toEqual({ nickname: null, onboardingCompleted: false });
    expect(() => storage.set("user", { nickname: null, onboardingCompleted: true })).not.toThrow();
    expect(() => storage.remove("user")).not.toThrow();
    warn.mockRestore();
  });

  it("스키마에 맞지 않는 값은 저장하지 않는다", () => {
    const { storage, backend } = setup();
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    storage.set("user", { nickname: 1 } as never);
    expect(backend.dump()["it:user"]).toBeUndefined();
    error.mockRestore();
  });

  describe("마이그레이션", () => {
    // v1: { name } → v2: { nickname } → v3: { nickname, onboardingCompleted }
    const V3 = z.object({ nickname: z.string(), onboardingCompleted: z.boolean() });
    const profile: KeyDefinition<z.infer<typeof V3>> = {
      schemaVersion: 3,
      schema: V3,
      defaultValue: () => ({ nickname: "", onboardingCompleted: false }),
      migrations: {
        1: (d) => ({ nickname: (d as { name: string }).name }),
        2: (d) => ({ ...(d as object), onboardingCompleted: false }),
      },
    };

    it("낮은 버전은 단계별로 올리고 새 버전으로 다시 저장한다", () => {
      const backend = createMemoryBackend({ "it:profile": JSON.stringify({ schemaVersion: 1, data: { name: "kim" } }) });
      const recovered: RecoveryInfo[] = [];
      const storage = createStorage(backend, { profile }, { onRecover: (i) => recovered.push(i) });
      expect(storage.get("profile")).toEqual({ nickname: "kim", onboardingCompleted: false });
      expect(JSON.parse(backend.dump()["it:profile"]!)).toEqual({
        schemaVersion: 3,
        data: { nickname: "kim", onboardingCompleted: false },
      });
      expect(recovered).toEqual([]);
    });

    it("마이그레이션이 실패하면 해당 키만 초기화한다", () => {
      const backend = createMemoryBackend({
        "it:profile": JSON.stringify({ schemaVersion: 1, data: null }),
        "it:other": "keep",
      });
      const recovered: RecoveryInfo[] = [];
      const storage = createStorage(backend, { profile }, { onRecover: (i) => recovered.push(i) });
      expect(storage.get("profile")).toEqual({ nickname: "", onboardingCompleted: false });
      expect(recovered).toEqual([{ key: "profile", reason: "MIGRATION_FAILED" }]);
      expect(backend.dump()).toEqual({ "it:other": "keep" });
    });

    it("마이그레이션 결과가 스키마와 다르면 초기화한다", () => {
      const backend = createMemoryBackend({ "it:profile": JSON.stringify({ schemaVersion: 2, data: { nickname: 7 } }) });
      const recovered: RecoveryInfo[] = [];
      const storage = createStorage(backend, { profile }, { onRecover: (i) => recovered.push(i) });
      expect(storage.get("profile").nickname).toBe("");
      expect(recovered[0]?.reason).toBe("SCHEMA_MISMATCH");
    });
  });
});
