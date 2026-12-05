/**
 * 디자인 토큰 (SPEC 3장).
 * 이 파일이 원본이고, app/globals.css의 @theme 블록은 cssVariables를 그대로 옮긴 것이다.
 * 두 곳이 어긋나면 tests/config/theme.test.ts가 실패한다.
 */

/** 기본 토큰 */
export const colors = {
  primary: "#3182F6",
  background: "#FFFFFF",
  backgroundSecondary: "#F4F6F8",
  textPrimary: "#191F28",
  textSecondary: "#8B95A1",
  border: "#E5E8EB",
  /** 상승·수익 */
  rise: "#F04452",
  /** 하락·손실 */
  fall: "#3182F6",
} as const;

/** 보조 컬러와 연한 배경. 아이콘·배지·강조 영역에만 쓴다. 한 화면에 3개 이하. */
export const palette = {
  /** 기본·개별주형 */
  blue: { solid: "#3182F6", tint: "#E8F3FF", band: "#EEF5FF", assetCard: "#F2F8FF" },
  /** 레버리지형 */
  orange: { solid: "#F08C00", tint: "#FFF3E0", notice: "#FFF8EC" },
  /** 인버스·방어형 */
  green: { solid: "#12A150", tint: "#E5F7EE" },
  /** 변동성형 */
  purple: { solid: "#7C5CE6", tint: "#F1EDFD", locked: "#F6F3FE" },
  /** 상승·매수 */
  red: { solid: "#F04452", tint: "#FEECEE" },
} as const;

/** 리그 1~3위 원형 배지 */
export const medal = {
  gold: "#FFC342",
  silver: "#B0B8C1",
  bronze: "#E0A26E",
} as const;

/**
 * 매매 버튼 색 (고정). 하락색과 Primary가 같은 블루이므로
 * 매수 계열 = 빨강, 매도 = 파랑, 관망 = 회색. 일반 CTA만 Primary를 쓴다.
 */
export const tradeButton = {
  buy: { background: "#F04452", text: "#FFFFFF" },
  sell: { background: "#3182F6", text: "#FFFFFF" },
  hold: { background: "#F4F6F8", text: "#191F28" },
} as const;

/** 카드 Radius 16~20px */
export const radius = {
  card: 16,
  cardLarge: 20,
} as const;

export const layout = {
  /** 모바일 컬럼 최대 너비 */
  maxWidth: 480,
  /** 하단 네비 높이 (Safe Area 제외) */
  bottomNavHeight: 64,
  /** 최소 터치 영역 44×44px */
  minTouchTarget: 44,
} as const;

export const typography = {
  fontFamily:
    '"Pretendard Variable", Pretendard, -apple-system, BlinkMacSystemFont, system-ui, "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", sans-serif',
} as const;

/** 본문 텍스트 최소 대비 (SPEC 3장) */
export const minTextContrast = 4.5;

/**
 * Tailwind v4 @theme 변수 ↔ 토큰 매핑.
 * 클래스 예: bg-primary, text-fg, text-fg-sub, border-line, bg-buy, rounded-card, max-w-app, h-nav
 */
export const cssVariables: Record<string, string> = {
  "--color-white": "#FFFFFF",
  "--color-primary": colors.primary,
  "--color-surface": colors.background,
  "--color-surface-sub": colors.backgroundSecondary,
  "--color-fg": colors.textPrimary,
  "--color-fg-sub": colors.textSecondary,
  "--color-line": colors.border,
  "--color-rise": colors.rise,
  "--color-fall": colors.fall,

  "--color-blue": palette.blue.solid,
  "--color-blue-tint": palette.blue.tint,
  "--color-blue-band": palette.blue.band,
  "--color-blue-card": palette.blue.assetCard,
  "--color-orange": palette.orange.solid,
  "--color-orange-tint": palette.orange.tint,
  "--color-orange-notice": palette.orange.notice,
  "--color-green": palette.green.solid,
  "--color-green-tint": palette.green.tint,
  "--color-purple": palette.purple.solid,
  "--color-purple-tint": palette.purple.tint,
  "--color-purple-lock": palette.purple.locked,
  "--color-red": palette.red.solid,
  "--color-red-tint": palette.red.tint,

  "--color-gold": medal.gold,
  "--color-silver": medal.silver,
  "--color-bronze": medal.bronze,

  "--color-buy": tradeButton.buy.background,
  "--color-buy-fg": tradeButton.buy.text,
  "--color-sell": tradeButton.sell.background,
  "--color-sell-fg": tradeButton.sell.text,
  "--color-hold": tradeButton.hold.background,
  "--color-hold-fg": tradeButton.hold.text,

  "--radius-card": `${radius.card}px`,
  "--radius-card-lg": `${radius.cardLarge}px`,
  "--container-app": `${layout.maxWidth}px`,
  "--spacing-nav": `${layout.bottomNavHeight}px`,
  "--spacing-touch": `${layout.minTouchTarget}px`,
};
