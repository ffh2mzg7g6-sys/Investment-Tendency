# config/

바꿀 수 있는 설정값을 한곳에 모은다. 코드 곳곳에 숫자를 직접 쓰지 말고 여기서 가져온다.

| 파일 | 내용 |
| --- | --- |
| `theme.ts` | 디자인 토큰 (SPEC 3장). `app/globals.css`의 `@theme`와 같은 값이어야 한다 |
| `trading.ts` | 초기 자금, 수수료율 등 매매 규칙 기본값 (SPEC 8장) |
| `assessment.ts` | 점수 가중치, 노출 범위, 데이터 부족 기준, 신뢰도 기준 (SPEC 9장) |
| `monetization.ts` | 가격, 무료 재진단 횟수 (SPEC 13장) |
| `navigation.ts` | 하단 네비 탭 목록, 네비를 숨기는 경로 |
