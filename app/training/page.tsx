import type { Metadata } from "next";
import { PageHeader } from "@/components/PageHeader";

export const metadata: Metadata = { title: "훈련소 | 나의 투자 강점 찾기" };

export default function TrainingPage() {
  return <PageHeader title="훈련소" />;
}
