import type { Metadata } from "next";
import { TestIntroScreen } from "@/features/trading/play/TestIntroScreen";

export const metadata: Metadata = { title: "테스트 | 나의 투자 강점 찾기" };

export default function TestPage() {
  return <TestIntroScreen />;
}
