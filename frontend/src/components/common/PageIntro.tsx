import type { ReactNode } from 'react';

export default function PageIntro({ title, children }: { title: string; children: ReactNode }) {
  return (
    <header className="border-b border-stone-200 bg-[#eeefe5]">
      <div className="atlas-wrap grid gap-4 py-9 md:grid-cols-[1.1fr_1fr] md:items-end md:gap-12 md:py-14">
        <h1 className="atlas-heading">{title}</h1>
        <div className="max-w-xl border-l-2 border-emerald-700/40 pl-4 leading-relaxed text-stone-700">{children}</div>
      </div>
    </header>
  );
}
