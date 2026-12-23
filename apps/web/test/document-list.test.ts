import { describe, expect, it, vi } from 'vitest';
import { listSearch, pageOf } from '@/features/shared/use-document-list';

vi.mock('next/navigation', () => ({ useRouter: vi.fn(), useSearchParams: vi.fn() }));

const p = (s: string) => new URLSearchParams(s);

describe('posisi daftar dokumen di URL', () => {
  it('filter dan halaman dibawa ke detail dan kembali; parameter lain dibuang', () => {
    expect(listSearch(p('status=DRAFT&page=2&doc=a1'))).toBe('?status=DRAFT&page=2');
    expect(listSearch(p('page=1'))).toBe('');
    expect(listSearch(p('status=NGAWUR'))).toBe('');
  });
  it('nomor halaman yang tidak masuk akal = 1', () => {
    expect(['', 'page=0', 'page=-2', 'page=1.5', 'page=abc'].map((s) => pageOf(p(s)))).toEqual([
      1, 1, 1, 1, 1,
    ]);
    expect(pageOf(p('page=3'))).toBe(3);
  });
});
