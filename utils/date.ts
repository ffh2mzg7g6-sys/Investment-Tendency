/** KST 기준 날짜 (SPEC 5장 날짜 기반 선택, PLAN D-16: KST 자정 리셋) */

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** KST 날짜의 일련번호 (1970-01-01 KST = 0) */
export function kstDaySerial(date: Date): number {
  return Math.floor((date.getTime() + KST_OFFSET_MS) / DAY_MS);
}

/** 날짜 일련번호로 목록에서 하루 하나 고른다 */
export function pickByDaySerial<T>(items: readonly T[], serial: number): T | null {
  if (items.length === 0) return null;
  return items[((serial % items.length) + items.length) % items.length] ?? null;
}
