import { Newspaper } from "lucide-react";
import { IconCircle } from "@/components/IconCircle";
import type { NewsItem } from "@/types/scenario";

/** 시장 정보. 신호(긍정·부정·불확실)는 내부 데이터라 화면에 표시하지 않는다 */
export function NewsList({ title, news, emptyText }: { title: string; news: NewsItem[]; emptyText?: string }) {
  return (
    <section aria-label={title}>
      <h2 className="text-[17px] font-semibold text-fg">{title}</h2>
      {news.length === 0 ? (
        <p className="mt-2 text-[14px] text-fg-sub">{emptyText ?? "새로운 소식이 없어요."}</p>
      ) : (
        <ul className="mt-3 flex flex-col gap-3">
          {news.map((n) => (
            <li key={n.id} className="flex items-start gap-3">
              <IconCircle icon={Newspaper} tone="blue" size={32} />
              <p className="pt-1 text-[15px] leading-6 break-keep text-fg">{n.text}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
