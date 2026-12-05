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

export function isNavHidden(pathname: string | null | undefined): boolean {
  const path = normalizePath(pathname);
  return navHiddenPaths.some((p) => path === p || path.startsWith(`${p}/`));
}
