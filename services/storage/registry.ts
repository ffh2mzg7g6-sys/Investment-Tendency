/**
 * 앱 저장 키 목록 (PLAN 8장). 키를 추가할 때는 여기에 스키마·버전·기본값을 함께 등록한다.
 * 스키마를 바꾸면 schemaVersion을 올리고 migrations[이전 버전]에 변환 함수를 넣는다.
 */
import { DiagnosisListSchema, DiagnosisSessionSchema, UserSettingsSchema } from "@/types/session";
import type { KeyDefinition } from "./types";
import type { DiagnosisRecord, DiagnosisSession, UserSettings } from "@/types/session";

const user: KeyDefinition<UserSettings> = {
  schemaVersion: 1,
  schema: UserSettingsSchema,
  defaultValue: () => ({ nickname: null, onboardingCompleted: false }),
};

const activeSession: KeyDefinition<DiagnosisSession | null> = {
  schemaVersion: 1,
  schema: DiagnosisSessionSchema.nullable(),
  defaultValue: () => null,
};

const diagnoses: KeyDefinition<DiagnosisRecord[]> = {
  schemaVersion: 1,
  schema: DiagnosisListSchema,
  defaultValue: () => [],
};

export const appRegistry = { user, activeSession, diagnoses };

export type AppRegistry = typeof appRegistry;
export type AppStorageKey = keyof AppRegistry;
