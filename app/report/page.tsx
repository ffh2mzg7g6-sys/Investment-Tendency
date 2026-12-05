import { Suspense } from "react";
import type { Metadata } from "next";
import { LoadingBlock } from "@/components/States";
import { ReportSummary } from "@/features/report/ReportSummary";

export const metadata: Metadata = { title: "진단 결과 | 나의 투자 강점 찾기" };

/** 정적 export: 동적 경로 대신 /report?id=... (SPEC 14장) */
export default function ReportPage() {
  return (
    <Suspense fallback={<LoadingBlock className="px-5 pt-8" />}>
      <ReportSummary />
    </Suspense>
  );
}
