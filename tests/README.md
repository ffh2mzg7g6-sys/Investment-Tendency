# tests/

Vitest 테스트. `npm run test`로 실행한다.

- `config/`: 설정값과 디자인 토큰 동기화 검사 (STEP 0)
- `trading.test.ts`: 매매 엔진 (SPEC 8장 검증 예시, 무작위 1,000회 불변식, 레버리지·인버스, 시드 변형, 정산, 시나리오 스키마) (STEP 1)
- `fixtures/`: 테스트 전용 시나리오 JSON (개별주, 레버리지 2배, 인버스). `data/scenarios/`와 분리한다
- `assessment.test.ts`: 분석 엔진 (경로 생성·메모이즈, R·K·T, 판정, 공동 순위·대표 성향·신뢰도, 보조 지표, 설명 문장, 300ms 성능) (STEP 2)
- `scenarios.test.ts`: 실제 시나리오 데이터 (index.ts 누락, 스키마, pool·유형별 수량, 패턴 중복, 조회 함수, 시드 변형 가격) + 가상 시장 브리핑 스키마 (STEP 3)
- 예정: 저장소 손상 복구

데이터 품질(변동폭, 신호-가격 불일치, 뉴스 문구 재사용, 비교 경로 수익률 쏠림)은 `npm run validate`(`scripts/validate-scenarios.ts`)가 따로 검사한다.
