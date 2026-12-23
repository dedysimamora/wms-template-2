import { parseDecimal } from '@/lib/number';

/**
 * Isian barang yang belum disimpan, dan aturan scan TANPA Enter. Scanner mengetik ke isian yang sedang
 * aktif, jadi kode baru menempel pada isi lama (`KODE-A` + `KODE-A`). Tanda akhir scan adalah jeda, dan
 * scan dibedakan dari ketikan orang lewat kecepatannya. Fungsi di sini murni; waktunya diatur `AddLineForm`.
 */
export type ScanRow = { id: number; code: string; qty: string; error?: string };
export type ScanField = 'code' | 'qty';

/** Tidak ada karakter baru selama ini = scan selesai. */
export const SCAN_IDLE_MS = 150;
const MAX_MS_PER_CHAR = 50;
const MIN_LENGTH = 4;

/** Teks yang baru masuk ke `before`; `null` = isi lama diganti atau dihapus, bukan ditambah. */
export function insertedText(before: string, after: string): string | null {
  if (after.length <= before.length) return null;
  if (after.startsWith(before)) return after.slice(before.length);
  if (after.endsWith(before)) return after.slice(0, after.length - before.length);
  // Kursor di tengah: bagian depan dan belakang isi lama tetap ada.
  let head = 0;
  while (before[head] === after[head]) head++;
  const tail = before.slice(head);
  return after.endsWith(tail) ? after.slice(head, after.length - tail.length) : null;
}

/** `elapsedMs` = karakter pertama sampai terakhir; teks yang masuk sekaligus (tempel, IME) = 0. */
export function isScan(text: string, elapsedMs: number, field: ScanField): boolean {
  if (text.trim().length < MIN_LENGTH || elapsedMs > text.length * MAX_MS_PER_CHAR) return false;
  // Di isian qty, angka pendek adalah qty yang diketik cepat atau ditempel.
  return field === 'code' || !/^[\d.,]{1,5}$/.test(text.trim());
}

/** Qty ditambah satu; ditulis dengan pemisah desimal yang dibaca kembali dengan benar oleh form. */
export function plusOne(qty: string, locale: string): string {
  const s = String(Number(((parseDecimal(qty) ?? 0) + 1).toFixed(6)));
  return locale.startsWith('en') ? s : s.replace('.', ',');
}

/**
 * Satu scan masuk: kode yang sudah terbuka → qty-nya bertambah; kode lain → isian kosong yang ada, atau
 * isian baru dengan qty 1. `target` = baris yang harus aktif sesudahnya.
 */
export function applyScan(
  rows: ScanRow[],
  scanned: string,
  newId: number,
  locale: string,
): { rows: ScanRow[]; target: number } {
  const code = scanned.trim();
  const same = rows.find((r) => r.code.trim() === code);
  if (same)
    return {
      rows: rows.map((r) =>
        r === same ? { ...r, qty: plusOne(r.qty, locale), error: undefined } : r,
      ),
      target: same.id,
    };
  const empty = rows.find((r) => !r.code.trim());
  if (empty) return { rows: rows.map((r) => (r === empty ? { ...r, code } : r)), target: empty.id };
  return { rows: [...rows, { id: newId, code, qty: '1' }], target: newId };
}
