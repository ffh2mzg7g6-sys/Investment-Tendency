# stores/

Zustand 스토어. persist 미들웨어는 쓰지 않고 `services/storage`를 직접 호출한다.
**미래 가격과 미래 뉴스는 스토어에 넣지 않는다** (SPEC 7장).

| 스토어 | 담는 것 | 저장 키 |
| --- | --- | --- |
| `userStore` | 닉네임, 온보딩 완료 | `user` |
| `testStore` | 진행 중인 진단(시나리오 ID·버전·시드 × 4, 고른 행동), 화면 데이터 `screen`(현재 턴까지), 체결 잠금 | `activeSession` |
| `historyStore` | 진단 기록(매매 기록 + 분석 결과), 오래된 순 | `diagnoses` |
| `uiStore` | 토스트, 마지막 탭 (저장 안 함) | - |

확정 가격 경로는 `features/trading/play/session.ts`의 모듈 캐시에만 있고, `computeScreen`이 현재 턴까지 잘라 `screen`을 만든다.
앱 시작 시 `AppShell`이 `hydrateStores()`로 저장소를 한 번 읽는다.
