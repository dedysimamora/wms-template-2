import type { ReactNode } from 'react';
import { BRAND } from '@/brand/brand';

export default function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <main className="grid min-h-dvh place-items-center bg-surface-1 px-6 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={BRAND.logo} alt="" className="size-9 rounded-lg" />
          <span className="text-lg font-semibold tracking-tight">{BRAND.name}</span>
        </div>
        {children}
      </div>
    </main>
  );
}
