"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ClipboardCheck, Dumbbell, House, Trophy, type LucideIcon } from "lucide-react";
import { bottomNavTabs, isTabActive, type BottomNavTabKey } from "@/config/navigation";

const tabIcons: Record<BottomNavTabKey, LucideIcon> = {
  home: House,
  test: ClipboardCheck,
  training: Dumbbell,
  league: Trophy,
};

/** 하단 4탭 고정 네비 (SPEC 4장). 활성 탭은 Primary 블루, Safe Area 적용. */
export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="주요 메뉴"
      className="fixed bottom-0 left-1/2 z-40 w-full max-w-app -translate-x-1/2 border-t border-line bg-surface pb-safe"
    >
      {/* 상단 테두리 1px를 포함해 전체 높이가 --spacing-nav와 같도록 맞춘다 */}
      <ul className="flex h-[calc(var(--spacing-nav)-1px)]">
        {bottomNavTabs.map((tab) => {
          const active = isTabActive(tab.href, pathname);
          const Icon = tabIcons[tab.key];
          return (
            <li key={tab.key} className="flex-1">
              <Link
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={`flex h-full min-h-touch min-w-touch flex-col items-center justify-center gap-1 text-[11px] font-medium ${
                  active ? "text-primary" : "text-fg-sub"
                }`}
              >
                <Icon aria-hidden size={24} strokeWidth={active ? 2.4 : 2} />
                <span>{tab.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
