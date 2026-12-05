"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { hasOwnDisclaimer, isNavHidden, normalizePath } from "@/config/navigation";
import { hydrateStores, useUiStore } from "@/stores";
import { BottomNav } from "./BottomNav";
import { Disclaimer } from "./Disclaimer";
import { ToastHost } from "./ToastHost";

/**
 * 공통 레이아웃: 최대 480px 모바일 컬럼 + 하단 네비.
 * 네비가 보이는 화면은 네비 높이 + Safe Area 만큼 하단 여백을 둔다.
 * 플레이 화면(/play)은 네비와 하단 안내 문구를 숨긴다.
 * 처음 마운트될 때 저장소에서 스토어를 읽는다 (정적 export라 클라이언트에서만 읽을 수 있다).
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const showNav = !isNavHidden(pathname);
  const setLastTabPath = useUiStore((s) => s.setLastTabPath);

  useEffect(() => {
    hydrateStores();
  }, []);

  useEffect(() => {
    if (showNav) setLastTabPath(normalizePath(pathname));
  }, [pathname, showNav, setLastTabPath]);

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-app flex-col bg-surface">
      <main className={`flex flex-1 flex-col ${showNav ? "pb-safe-nav" : "pb-safe"}`}>
        <div className="flex-1">{children}</div>
        {showNav && !hasOwnDisclaimer(pathname) && <Disclaimer className="px-5 pt-10 pb-6" />}
      </main>
      {showNav && <BottomNav />}
      <ToastHost />
    </div>
  );
}
