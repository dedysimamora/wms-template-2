/**
 * Parse angka desimal dari input lokal: menerima `0.00001` atau `0,00001`.
 * Ribuan bertitik/koma tidak didukung (ratio UOM biasanya kecil/murni desimal).
 */
export function parseDecimal(raw: string): number | null {
  const s = raw.trim().replace(/\s/g, '');
  if (!s) return null;
  // satu pemisah desimal: koma atau titik
  const normalized = s.includes(',') && !s.includes('.') ? s.replace(',', '.') : s;
  if (!/^-?\d+(\.\d+)?$/.test(normalized)) return null;
  const n = Number(normalized);
  return Number.isFinite(n) ? n : null;
}

/**
 * Qty untuk tampilan: pemisah ribuan sesuai bahasa, tanpa nol ekor (`12400.0000` → `12.400`).
 * Nilai dari API berupa string desimal dan diformat langsung, tanpa pembulatan.
 */
export function formatQty(value: string | number, locale: string): string {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 6 }).format(
    value as Intl.StringNumericLiteral,
  );
}

/**
 * `1.500` (id) atau `1,500` (en) hampir pasti berarti seribu lima ratus, sama seperti yang ditampilkan
 * `formatQty`, tetapi `parseDecimal` membacanya 1,5. Qty seperti ini ditolak, tidak ditebak.
 */
export function looksLikeThousands(raw: string, locale: string): boolean {
  const s = raw.trim();
  return locale.startsWith('en')
    ? /^[1-9]\d{0,2}(,\d{3})+$/.test(s)
    : /^[1-9]\d{0,2}(\.\d{3})+$/.test(s);
}

/**
 * Delapan digit atau lebih di isian qty hampir pasti barcode (EAN-8 ke atas) yang di-scan saat kursor
 * masih di qty. Ditolak, supaya tidak tercatat sebagai jumlah barang.
 */
export function looksLikeBarcode(raw: string): boolean {
  return /^\d{8,}$/.test(raw.trim());
}
