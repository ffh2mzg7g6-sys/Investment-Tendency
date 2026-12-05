/**
 * 프리미엄 상세 분석 잠금 여부 (SPEC 10장). 리포트의 잠금 표시는 이 함수 하나로만 정한다.
 *
 * 지금은 개발용으로 항상 잠금(false) → 흐린 미리보기만 보여준다.
 * STEP 7에서 모의 광고·모의 결제로 진단 1건씩 잠금을 해제하는 entitlement 저장소를 읽도록 바꾼다.
 * 잠금 여부는 화면 표시만 바꾸며 점수·순위 계산에는 들어가지 않는다 (SPEC 9장).
 */
export function isPremiumUnlocked(reportId: string): boolean {
  void reportId;
  return false;
}
