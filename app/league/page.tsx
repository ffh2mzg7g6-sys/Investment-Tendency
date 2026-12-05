import type { Metadata } from "next";
import { PageHeader } from "@/components/PageHeader";

export const metadata: Metadata = { title: "리그 | 나의 투자 강점 찾기" };

export default function LeaguePage() {
  return <PageHeader title="리그" />;
}
