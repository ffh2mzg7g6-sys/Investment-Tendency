# features/report/

결과 리포트 (SPEC 10장, `/report?id=<진단 ID>`).

- `reportModel.ts`: 저장된 진단 기록(`DiagnosisRecord`)만으로 화면 데이터를 만드는 순수 함수 `buildReportView`. 점수를 다시 계산하지 않고, 문장은 `generateInsights`와 `data/copy/report.ts` 템플릿에 실제 수치를 채워 만든다.
- `premium.ts`: `isPremiumUnlocked(reportId)` 하나로 상세 분석 잠금을 정한다. 지금은 개발용으로 항상 `false`(흐린 미리보기). STEP 7에서 모의 광고·결제 잠금 해제와 연결한다.
- `ReportScreen.tsx`: 대표 투자 성향(미선정 사유), 투자 강점 순위(공동 순위, 관망 전략·데이터 부족 별도), 기본 분석, 유형별 점수 변화(진단 2회 이상), 상세 분석, 재도전, 안전 안내 문구.
- `PremiumSection.tsx`, `TradeReplay.tsx`: 턴별 복기(미니 차트 + 판단 선택 + 결과), 손실 구간, 최대 손실 노출 시점, 매수·매도 타이밍, 반복 행동, R·K·T, 강점·약점, 맞춤 훈련 추천.
- `RetakeButton.tsx`: "새로운 시장에서 다시 도전하기". 기존 기록은 두고 직전 진단과 다른 시나리오·새 시드로 시작한다. 재진단 비용 조건은 STEP 7에서 붙인다.

결과 카드 공유는 STEP 7에서 추가한다.
