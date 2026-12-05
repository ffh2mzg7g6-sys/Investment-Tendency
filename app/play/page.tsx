import type { Metadata } from "next";
import { PlayScreen } from "@/features/trading/play/PlayScreen";

export const metadata: Metadata = { title: "모의투자 | 나의 투자 강점 찾기" };

export default function PlayPage() {
  return <PlayScreen />;
}
