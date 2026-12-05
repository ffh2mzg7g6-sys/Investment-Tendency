"use client";

import { usePathname } from "next/navigation";
import { isNavHidden } from "@/config/navigation";
import { BottomNav } from "./BottomNav";
import { Disclaimer } from "./Disclaimer";

/**
 * 공통 레이아웃: 최대 480px 모바일 컬럼 + 하단 네비.
 * 네비가 보이는 화면은 네비 높이 + Safe Area 만큼 하단 여백을 둔다.
 * 플레이 화면(/play)은 네비와 하단 안내 문구를 숨긴다.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const showNav = !isNavHidden(pathname);

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-app flex-col bg-surface">
      <main className={`flex flex-1 flex-col ${showNav ? "pb-safe-nav" : "pb-safe"}`}>
        <div className="flex-1">{children}</div>
        {showNav && <Disclaimer className="px-5 pt-10 pb-6" />}
      </main>
      {showNav && <BottomNav />}
    </div>
  );
}
