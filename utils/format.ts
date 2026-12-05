/**
 * 표시 형식 (PLAN 7.3). 계산은 하지 않고 이미 계산된 값을 문자열로 바꾸기만 한다.
 */

const won = new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 0 });
const decimal2 = new Intl.NumberFormat("ko-KR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 30000000 → "30,000,000원" */
export function formatWon(value: number): string {
  return `${won.format(value)}원`;
}

/** 부호 붙인 원: +1,000원 / -1,000원 / 0원 */
export function formatSignedWon(value: number): string {
  if (value === 0) return "0원";
  return `${value > 0 ? "+" : "-"}${won.format(Math.abs(value))}원`;
}

/** 4.893 → "+4.89%", -1 → "-1.00%", 0 → "0.00%" */
export function formatPct(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  if (rounded === 0) return "0.00%";
  return `${rounded > 0 ? "+" : "-"}${decimal2.format(Math.abs(rounded))}%`;
}

/** 0~1 비율 → "45%" */
export function formatRatio(ratio: number): string {
  return `${Math.round(ratio * 100)}%`;
}

export function formatQty(qty: number): string {
  return `${won.format(qty)}주`;
}

/** 가격(정수 원 또는 지수 소수 2자리) */
export function formatPrice(value: number, precision = 0): string {
  return precision === 0 ? won.format(value) : decimal2.format(value);
}

/** 상승 빨강 / 하락 파랑 / 0 기본 */
export function toneClass(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  if (rounded > 0) return "text-rise";
  if (rounded < 0) return "text-fall";
  return "text-fg";
}

/** ISO → "2026. 12. 5." (KST) */
export function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", year: "numeric", month: "numeric", day: "numeric" }).format(date);
}
