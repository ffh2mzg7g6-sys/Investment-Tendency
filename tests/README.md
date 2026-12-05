# tests/

Vitest 테스트. `npm run test`로 실행한다.

- `config/`: 설정값과 디자인 토큰 동기화 검사 (STEP 0)
- `trading.test.ts`: 매매 엔진 (SPEC 8장 검증 예시, 무작위 1,000회 불변식, 레버리지·인버스, 시드 변형, 정산, 시나리오 스키마) (STEP 1)
- `fixtures/`: 테스트 전용 시나리오 JSON (개별주, 레버리지 2배, 인버스). `data/scenarios/`와 분리한다
- 예정: 분석 엔진, 실제 시나리오 데이터 검사, 저장소 손상 복구
