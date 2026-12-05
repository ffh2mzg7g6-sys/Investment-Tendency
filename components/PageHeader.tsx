/** 탭 화면 상단 제목. 큰 제목을 피하고 22px로 고정한다 (SPEC 3장 금지 사항). */
export function PageHeader({ title }: { title: string }) {
  return (
    <header className="px-5 pt-6 pb-4">
      <h1 className="text-[22px] leading-8 font-bold text-fg">{title}</h1>
    </header>
  );
}
