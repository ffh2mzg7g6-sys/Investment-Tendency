import { Info } from "lucide-react";
import { Button } from "@/components/Button";
import { IconCircle } from "@/components/IconCircle";
import type { ProductGuide } from "@/data/copy/productGuide";
import type { ProductInfo, ScreenHeader } from "./session";

/** 라운드 2·3 시작 전 상품 안내 (SPEC 6장). 구조와 손실 위험만 설명하고 방향은 암시하지 않는다 */
export function ProductGuideCard({
  header,
  product,
  guide,
  onConfirm,
}: {
  header: ScreenHeader;
  product: ProductInfo;
  guide: ProductGuide;
  onConfirm: () => void;
}) {
  return (
    <div className="flex flex-1 flex-col px-5 pt-8 pb-6">
      <p className="text-[13px] text-fg-sub">
        라운드 {header.round} · {header.exposedName}
      </p>
      <h1 className="mt-1 text-[22px] leading-8 font-bold break-keep text-fg">시작하기 전에 상품을 확인해 주세요</h1>

      <section className="mt-6 rounded-card-lg bg-orange-notice p-5" aria-label="상품 안내">
        <div className="flex items-center gap-2.5">
          <IconCircle icon={Info} tone="orange" size={32} />
          <h2 className="text-[17px] font-semibold text-fg">{guide.title}</h2>
        </div>
        <p className="mt-3 text-[15px] leading-6 break-keep text-fg">{guide.structure}</p>
        <h3 className="mt-5 text-[14px] font-semibold text-fg">손실 위험</h3>
        <ul className="mt-2 flex flex-col gap-2">
          {guide.risks.map((r) => (
            <li key={r} className="flex gap-2 text-[14px] leading-5 break-keep text-fg">
              <span aria-hidden className="mt-2 size-1 shrink-0 rounded-full bg-fg" />
              {r}
            </li>
          ))}
        </ul>
      </section>

      <p className="mt-4 text-[13px] text-fg-sub">
        이번 라운드 상품: {product.assetName} ({product.productType})
      </p>

      <div className="mt-auto pt-10">
        <Button block onClick={onConfirm}>
          확인했어요
        </Button>
      </div>
    </div>
  );
}
