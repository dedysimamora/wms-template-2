/** Halaman terakhir untuk `total` item (minimal 1). */
export const lastPage = (total: number, perPage: number) => Math.max(1, Math.ceil(total / perPage));

/**
 * Item terakhir di halaman terakhir hilang (mis. antrean dikonfirmasi) → mundur ke halaman yang masih
 * ada, supaya halaman kosong tidak terbaca sebagai "tidak ada data". Disetel saat render, bukan di effect.
 */
export function useClampPage(
  page: number,
  setPage: (p: number) => void,
  perPage: number,
  total: number | undefined,
) {
  if (total === undefined) return;
  const last = lastPage(total, perPage);
  if (page > last) setPage(last);
}
