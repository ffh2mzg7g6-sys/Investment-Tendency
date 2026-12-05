import { AlertCircle, type LucideIcon } from "lucide-react";
import { Button } from "./Button";

/** 로딩 자리 표시 */
export function Skeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden className={`animate-pulse rounded-card bg-surface-sub ${className}`} />;
}

/** 화면 전체 로딩 */
export function LoadingBlock({ label = "불러오는 중이에요", className = "" }: { label?: string; className?: string }) {
  return (
    <div role="status" aria-live="polite" className={`flex flex-col gap-3 ${className}`}>
      <span className="sr-only">{label}</span>
      <Skeleton className="h-7 w-2/3" />
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-14 w-full" />
    </div>
  );
}

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}

/** 데이터가 없을 때 */
export function EmptyState({ icon: Icon, title, description, action, className = "" }: EmptyStateProps) {
  return (
    <div className={`flex flex-col items-center px-6 py-8 text-center ${className}`}>
      <Icon aria-hidden size={28} className="text-fg-sub" strokeWidth={1.8} />
      <p className="mt-3 text-[15px] leading-6 font-semibold text-fg">{title}</p>
      {description && <p className="mt-1 text-[13px] leading-5 break-keep text-fg-sub">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

interface ErrorStateProps {
  title?: string;
  description?: string;
  retryLabel?: string;
  onRetry?: () => void;
  children?: React.ReactNode;
  className?: string;
}

/** 오류 상태 + 다시 시도 */
export function ErrorState({
  title = "문제가 생겼어요",
  description,
  retryLabel = "다시 시도",
  onRetry,
  children,
  className = "",
}: ErrorStateProps) {
  return (
    <div role="alert" className={`flex flex-col items-center px-6 py-10 text-center ${className}`}>
      <AlertCircle aria-hidden size={32} className="text-fg-sub" strokeWidth={1.8} />
      <p className="mt-3 text-[17px] leading-6 font-semibold text-fg">{title}</p>
      {description && <p className="mt-1.5 text-[14px] leading-5 break-keep text-fg-sub">{description}</p>}
      <div className="mt-6 flex w-full flex-col gap-2">
        {onRetry && (
          <Button block onClick={onRetry}>
            {retryLabel}
          </Button>
        )}
        {children}
      </div>
    </div>
  );
}
