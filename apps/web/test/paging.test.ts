import { describe, expect, it, vi } from 'vitest';
import { lastPage, useClampPage } from '@/lib/paging';

describe('paging', () => {
  it('lastPage: minimal 1, dibulatkan ke atas', () => {
    expect([0, 1, 50, 51, 100].map((n) => lastPage(n, 50))).toEqual([1, 1, 1, 2, 2]);
  });
  it('mundur ke halaman terakhir yang masih ada', () => {
    const setPage = vi.fn();
    useClampPage(2, setPage, 50, 50); // item ke-51 baru saja dikonfirmasi
    expect(setPage).toHaveBeenCalledExactlyOnceWith(1);
  });
  it('halaman yang masih ada atau total belum diketahui tidak diubah', () => {
    const setPage = vi.fn();
    useClampPage(2, setPage, 50, 51);
    useClampPage(1, setPage, 50, 0);
    useClampPage(3, setPage, 50, undefined);
    expect(setPage).not.toHaveBeenCalled();
  });
});
