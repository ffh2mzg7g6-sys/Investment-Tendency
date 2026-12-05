/**
 * 진단 기록 (SPEC 5·14장). 저장 키: diagnoses. 오래된 순으로 쌓고 지우지 않는다 (재도전해도 기록 유지).
 */
import { create } from "zustand";
import { getStorage } from "@/services/storage";
import type { DiagnosisRecord } from "@/types/session";

interface HistoryStore {
  hydrated: boolean;
  /** 오래된 순 */
  diagnoses: DiagnosisRecord[];
  hydrate(): void;
  add(record: DiagnosisRecord): void;
}

export const useHistoryStore = create<HistoryStore>()((set, get) => ({
  hydrated: false,
  diagnoses: [],

  hydrate() {
    if (get().hydrated) return;
    set({ diagnoses: getStorage().get("diagnoses"), hydrated: true });
  },

  add(record) {
    // 같은 ID가 이미 있으면 덮어쓰지 않는다 (중복 저장 방지)
    if (get().diagnoses.some((d) => d.id === record.id)) return;
    const diagnoses = [...get().diagnoses, record];
    set({ diagnoses });
    getStorage().set("diagnoses", diagnoses);
  },
}));

export function selectLatestDiagnosis(state: Pick<HistoryStore, "diagnoses">): DiagnosisRecord | null {
  return state.diagnoses[state.diagnoses.length - 1] ?? null;
}

export function findDiagnosis(diagnoses: readonly DiagnosisRecord[], id: string | null): DiagnosisRecord | null {
  if (!id) return null;
  return diagnoses.find((d) => d.id === id) ?? null;
}
