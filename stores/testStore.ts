/**
 * 진행 중인 진단 테스트 (SPEC 6·7장). 저장 키: activeSession
 *
 * - 저장: 시나리오 식별자(ID·버전·시드) × 4와 사용자가 고른 행동뿐이다.
 * - screen: 화면에 넘겨주는 데이터. computeScreen이 현재 턴까지만 잘라서 만든다.
 *   확정 가격 경로(미래 가격·뉴스 포함)는 features/trading/play/session.ts의 모듈 캐시에만 있고 이 store에는 없다.
 * - submitting: 매매 버튼을 누르는 즉시 잠근다. 같은 턴 번호(expectedTurn)를 다시 보내도 체결되지 않는다.
 */
import { create } from "zustand";
import { tradingConfig } from "@/config/trading";
import {
  acknowledgeGuide,
  buildDiagnosisRecord,
  computeScreen,
  createDiagnosisSession,
  moveToNextRound,
  planDiagnosisRounds,
  recordAction,
  SessionError,
  type PlayScreen,
  type SessionErrorCode,
} from "@/features/trading/play/session";
import { getStorage } from "@/services/storage";
import type { DiagnosisSession } from "@/types/session";
import type { Action } from "@/types/trading";
import { randomId, randomSeed } from "@/utils/id";
import { selectLatestDiagnosis, useHistoryStore } from "./historyStore";

export type TestErrorCode = SessionErrorCode | "UNKNOWN";

/** 다음 가격 공개 애니메이션 동안 버튼을 잠가 둔다 (SPEC 7장: 0.5초 이내) */
export const REVEAL_LOCK_MS = Math.min(400, tradingConfig.revealAnimationMaxMs);

interface TestStore {
  hydrated: boolean;
  session: DiagnosisSession | null;
  screen: PlayScreen | null;
  error: TestErrorCode | null;
  submitting: boolean;
  finishing: boolean;
  hydrate(): void;
  /** 새 테스트: 4라운드 시나리오 ID·버전·시드를 확정해 저장한다 (진행 중인 테스트는 버린다) */
  start(): void;
  acknowledgeGuide(): void;
  /** 체결하면 true. 잠겨 있거나 턴이 맞지 않으면 false */
  act(action: Action, expectedTurn: number): boolean;
  nextRound(): void;
  abandon(): void;
  /** 4라운드 종료: 분석 → 진단 기록 저장 → 세션 삭제. 저장한 진단 ID를 돌려준다 */
  finish(): string | null;
}

function errorCode(error: unknown): TestErrorCode {
  if (error instanceof SessionError) return error.code;
  console.error(error);
  return "UNKNOWN";
}

export const useTestStore = create<TestStore>()((set, get) => {
  let unlockTimer: ReturnType<typeof setTimeout> | null = null;

  /** 세션을 저장하고 화면 데이터를 다시 만든다 */
  const commit = (session: DiagnosisSession | null) => {
    getStorage().set("activeSession", session);
    if (!session) {
      set({ session: null, screen: null, error: null });
      return;
    }
    try {
      set({ session, screen: computeScreen(session), error: null });
    } catch (error) {
      set({ session, screen: null, error: errorCode(error) });
    }
  };

  return {
    hydrated: false,
    session: null,
    screen: null,
    error: null,
    submitting: false,
    finishing: false,

    hydrate() {
      if (get().hydrated) return;
      const session = getStorage().get("activeSession");
      if (!session) {
        set({ hydrated: true });
        return;
      }
      try {
        set({ hydrated: true, session, screen: computeScreen(session), error: null });
      } catch (error) {
        set({ hydrated: true, session, screen: null, error: errorCode(error) });
      }
    },

    start() {
      const latest = selectLatestDiagnosis(useHistoryStore.getState());
      try {
        const plans = planDiagnosisRounds({
          previousPlans: latest?.rounds ?? [],
          random: () => randomSeed() / 0x100000000,
          nextSeed: randomSeed,
        });
        commit(createDiagnosisSession({ sessionId: randomId(), startedAt: new Date().toISOString(), plans }));
        set({ submitting: false, finishing: false });
      } catch (error) {
        set({ error: errorCode(error) });
      }
    },

    acknowledgeGuide() {
      const { session } = get();
      if (!session) return;
      commit(acknowledgeGuide(session));
    },

    act(action, expectedTurn) {
      const { session, submitting, screen } = get();
      if (!session || submitting || screen?.stage !== "DECIDE") return false;
      // 누르는 즉시 잠근다. 이후 호출은 위에서 걸러진다
      set({ submitting: true });
      try {
        const next = recordAction(session, action, expectedTurn, new Date().toISOString());
        if (!next) {
          set({ submitting: false });
          return false;
        }
        commit(next);
      } catch (error) {
        set({ submitting: false, error: errorCode(error) });
        return false;
      }
      if (unlockTimer) clearTimeout(unlockTimer);
      unlockTimer = setTimeout(() => {
        unlockTimer = null;
        set({ submitting: false });
      }, REVEAL_LOCK_MS);
      return true;
    },

    nextRound() {
      const { session } = get();
      if (!session) return;
      const next = moveToNextRound(session);
      if (next) commit(next);
    },

    abandon() {
      if (unlockTimer) clearTimeout(unlockTimer);
      set({ submitting: false, finishing: false });
      commit(null);
    },

    finish() {
      const { session, finishing } = get();
      if (!session || finishing) return null;
      set({ finishing: true });
      try {
        const history = useHistoryStore.getState();
        const record = buildDiagnosisRecord(
          session,
          history.diagnoses.map((d) => d.result),
          { id: randomId(), completedAt: new Date().toISOString() },
        );
        history.add(record);
        commit(null);
        set({ finishing: false });
        return record.id;
      } catch (error) {
        set({ finishing: false, error: errorCode(error) });
        return null;
      }
    },
  };
});
