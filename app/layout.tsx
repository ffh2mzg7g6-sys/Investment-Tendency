import type { Metadata, Viewport } from "next";
import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import "./globals.css";
import { AppShell } from "@/components/AppShell";
import { colors } from "@/config/theme";

export const metadata: Metadata = {
  title: "나의 투자 강점 찾기",
  description: "3,000만 원의 가상 자금으로 나만의 투자 강점을 발견해 보세요.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // env(safe-area-inset-*) 값을 받으려면 viewport-fit=cover가 필요하다
  viewportFit: "cover",
  themeColor: colors.background,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ko">
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
