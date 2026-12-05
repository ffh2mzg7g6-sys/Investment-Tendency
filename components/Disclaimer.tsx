import { DISCLAIMER_TEXT } from "@/data/copy/safety";

/** 안전 안내 문구 (SPEC 18장). 서비스 하단과 결과 화면에 표시한다. */
export function Disclaimer({ className = "" }: { className?: string }) {
  return (
    <p role="note" className={`text-xs leading-5 break-keep text-fg-sub ${className}`}>
      {DISCLAIMER_TEXT}
    </p>
  );
}
