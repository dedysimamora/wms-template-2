'use client';
import { usePathname, useSearchParams } from 'next/navigation';

/** Query string setelah satu parameter diubah; null = parameter dihapus. */
export function withParam(search: string, name: string, value: string | null): string {
  const p = new URLSearchParams(search);
  if (value === null) p.delete(name);
  else p.set(name, value);
  const s = p.toString();
  return s ? `?${s}` : '';
}

/**
 * Pilihan layar (dokumen/detail yang dibuka) disimpan di URL: tahan refresh, tombol Back bekerja, dan
 * tautannya bisa dibagikan. Memakai `history.pushState` karena datanya diambil di klien, jadi server
 * tidak perlu me-render ulang halaman; Next tetap memperbarui `useSearchParams`.
 */
export function useUrlParam(name: string): [string | null, (value: string | null) => void] {
  const pathname = usePathname();
  const value = useSearchParams().get(name);
  const set = (next: string | null) => {
    // Respons yang datang setelah user pindah halaman tidak boleh mengubah URL halaman barunya.
    if (window.location.pathname !== pathname) return;
    const search = withParam(window.location.search, name, next);
    if (search !== window.location.search)
      window.history.pushState(null, '', `${pathname}${search}`);
  };
  return [value, set];
}
