# services/

외부 의존을 인터페이스 뒤에 둔다. MVP는 로컬·모의 구현체를 쓰고, 나중에 실제 SDK로 교체한다.

| 모듈 | MVP 구현 | 향후 |
| --- | --- | --- |
| storage (구현됨) | localStorage(불가 시 메모리) + `{ schemaVersion, data }` + Zod 검증 + 마이그레이션. 손상 키만 초기화하고 토스트 안내. 키 등록: `storage/registry.ts` | 토스 저장소 SDK / Supabase |
| ads | 모의 보상형 광고 시트 | 앱인토스 광고 SDK |
| payments | 모의 500원 결제 시트 | 토스 인앱결제 |
| analytics | `track()` → localStorage 최근 1,000건 | 분석 도구 |
| share | 결과 카드 PNG, 텍스트 복사, Web Share API | - |
| stats | `data/mock/stats.json` | 실제 통계 API |
