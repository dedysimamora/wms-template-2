'use client';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect } from 'react';
import { lastPage } from '@/lib/paging';
import { withParam } from '@/lib/url-param';

/** Posisi daftar (filter dan halaman) dalam bentuk query string; parameter lain dibuang. */
export function listSearch(params: URLSearchParams): string {
  const page = pageOf(params);
  const filtered = withParam('', 'status', params.get('status') === 'DRAFT' ? 'DRAFT' : null);
  return withParam(filtered, 'page', page > 1 ? String(page) : null);
}

/** Nomor halaman dari URL; isian yang tidak masuk akal = halaman 1. */
export function pageOf(params: URLSearchParams): number {
  const n = Number(params.get('page'));
  return Number.isSafeInteger(n) && n > 0 ? n : 1;
}

/**
 * Keadaan daftar dokumen (receipt, picking, transfer) di URL. Tautan detail ikut membawanya, sehingga
 * tombol kembali di halaman detail membuka daftar di filter dan halaman yang sama.
 */
export function useDocumentList(path: string) {
  const router = useRouter();
  const params = useSearchParams();
  const search = listSearch(params);
  const write = (next: string, how: 'pushState' | 'replaceState') => {
    // Respons yang datang setelah user pindah halaman tidak boleh mengubah URL halaman barunya.
    if (window.location.pathname === path) window.history[how](null, '', `${path}${next}`);
  };
  const withPage = (p: number) => withParam(search, 'page', p > 1 ? String(p) : null);
  return {
    page: pageOf(params),
    draftOnly: params.get('status') === 'DRAFT', // dibuka dari Beranda
    setPage: (p: number) => write(withPage(p), 'pushState'),
    /** Koreksi halaman yang sudah tidak ada: tanpa entri riwayat, supaya Back tidak kembali ke sana. */
    fixPage: (p: number) => write(withPage(p), 'replaceState'),
    showAll: () => write('', 'pushState'),
    detailHref: (id: string) => `${path}/${id}${search}`,
    /** Buka dokumen yang baru dibuat, kecuali user sudah pindah halaman. */
    openNew: (id: string) => {
      if (window.location.pathname === path) router.push(`${path}/${id}`);
    },
  };
}

/** Seperti `useClampPage`, untuk nomor halaman yang disimpan di URL (URL tidak boleh diubah saat render). */
export function useClampUrlPage(
  page: number,
  fixPage: (p: number) => void,
  perPage: number,
  total: number | undefined,
) {
  useEffect(() => {
    if (total === undefined) return;
    const last = lastPage(total, perPage);
    if (page > last) fixPage(last);
  }, [page, fixPage, perPage, total]);
}
