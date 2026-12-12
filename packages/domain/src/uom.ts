/**
 * Konversi qty antar UOM dalam satu kategori.
 * Penyimpanan internal: `ratioToRef` = berapa unit referensi = 1 satuan ini.
 *
 * UI/API Odoo memakai Type + Ratio:
 *  - reference → ratio 1
 *  - bigger   → 1 satuan ini = ratio × referensi (Dozen ratio 12)
 *  - smaller  → 1 referensi = ratio × satuan ini (g ratio 1000 bila ref = kg)
 */

export const UOM_TYPES = ['reference', 'bigger', 'smaller'] as const;
export type UomType = (typeof UOM_TYPES)[number];

export function convertUomQty(qty: number, fromRatioToRef: number, toRatioToRef: number): number {
  if (!(fromRatioToRef > 0) || !(toRatioToRef > 0)) throw new Error('ratio_to_ref harus > 0');
  return (qty * fromRatioToRef) / toRatioToRef;
}

export function formatUomQty(n: number): string {
  if (!Number.isFinite(n)) return '0';
  const s = n.toFixed(6).replace(/\.?0+$/, '');
  return s === '-0' ? '0' : s;
}

/** Internal (ratio_to_ref + is_reference) → tampilan Odoo. */
export function toOdooTypeRatio(
  ratioToRef: number,
  isReference: boolean,
): { uom_type: UomType; ratio: number } {
  if (isReference) return { uom_type: 'reference', ratio: 1 };
  if (ratioToRef >= 1) return { uom_type: 'bigger', ratio: ratioToRef };
  return { uom_type: 'smaller', ratio: 1 / ratioToRef };
}

/** Input Odoo → penyimpanan internal. */
export function fromOdooTypeRatio(
  uomType: UomType,
  ratio: number,
): { ratio_to_ref: number; is_reference: boolean } {
  if (!(ratio > 0)) throw new Error('ratio harus > 0');
  if (uomType === 'reference') {
    if (ratio !== 1) throw new Error('referensi wajib ratio 1');
    return { ratio_to_ref: 1, is_reference: true };
  }
  // Ratio Odoo untuk bigger/smaller wajib ≥ 1 (sama seperti UI Odoo).
  // Nilai < 1 (mis. 0,001) akan terbalik saat dibaca ulang → tolak eksplisit.
  if (!(ratio >= 1))
    throw new Error(
      'Ratio harus ≥ 1. Contoh: ml → tipe Lebih kecil, ratio 1000 (bukan 0,001)',
    );
  if (uomType === 'bigger') return { ratio_to_ref: ratio, is_reference: false };
  return { ratio_to_ref: 1 / ratio, is_reference: false };
}

/**
 * Kode internal dari nama (UI Odoo tidak menampilkan code).
 * Hasil cocok regex kontrak: huruf besar/angka/_/-, 1–20 karakter.
 */
export function suggestUomCode(name: string): string {
  const base = name
    .trim()
    .toUpperCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 20);
  if (!base) return 'UOM';
  // pastikan diawali alnum
  return /^[A-Z0-9]/.test(base) ? base : `U${base}`.slice(0, 20);
}
