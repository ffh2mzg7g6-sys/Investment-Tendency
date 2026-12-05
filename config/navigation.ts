/** 하단 네비게이션 탭 (SPEC 4장). 아이콘은 components/BottomNav에서 매핑한다. */
export const bottomNavTabs = [
  { key: "home", label: "홈", href: "/" },
  { key: "test", label: "테스트", href: "/test" },
  { key: "training", label: "훈련소", href: "/training" },
  { key: "league", label: "리그", href: "/league" },
] as const;

export type BottomNavTabKey = (typeof bottomNavTabs)[number]["key"];

/** 네비를 숨기는 경로 (플레이 화면은 상단 나가기 버튼으로만 이동) */
export const navHiddenPaths = ["/play"] as const;

/** "/test/" → "/test", "" → "/" */
export function normalizePath(pathname: string | null | undefined): string {
  if (!pathname) return "/";
  const trimmed = pathname.replace(/\/+$/, "");
  return trimmed === "" ? "/" : trimmed;
}

export function isTabActive(href: string, pathname: string | null | undefined): boolean {
  const path = normalizePath(pathname);
  if (href === "/") return path === "/";
  return path === href || path.startsWith(`${href}/`);
}

/** 안전 안내 문구를 화면 안에 직접 배치하는 경로. 공통 레이아웃은 이 경로에서 문구를 다시 붙이지 않는다 (PLAN D-19) */
export const ownDisclaimerPaths = ["/report"] as const;

export function hasOwnDisclaimer(pathname: string | null | undefined): boolean {
  const path = normalizePath(pathname);
  return ownDisclaimerPaths.some((p) => path === p || path.startsWith(`${p}/`));
}

export function isNavHidden(pathname: string | null | undefined): boolean {
  const path = normalizePath(pathname);
  return navHiddenPaths.some((p) => path === p || path.startsWith(`${p}/`));
}
