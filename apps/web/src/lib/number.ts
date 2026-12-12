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
