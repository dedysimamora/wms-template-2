import { describe, expect, it } from 'vitest';
import {
  convertUomQty,
  formatUomQty,
  fromOdooTypeRatio,
  suggestUomCode,
  toOdooTypeRatio,
} from '../src/uom';

describe('convertUomQty', () => {
  it('KG ↔ G dalam kategori weight', () => {
    expect(convertUomQty(1, 1, 0.001)).toBe(1000);
    expect(convertUomQty(500, 0.001, 1)).toBe(0.5);
  });

  it('BOX 24 pcs → pcs', () => {
    expect(convertUomQty(2, 24, 1)).toBe(48);
    expect(convertUomQty(48, 1, 24)).toBe(2);
  });

  it('formatUomQty memangkas nol', () => {
    expect(formatUomQty(1000)).toBe('1000');
    expect(formatUomQty(0.5)).toBe('0.5');
  });
});

describe('Odoo type + ratio ↔ ratio_to_ref', () => {
  it('bigger Dozen 12', () => {
    expect(fromOdooTypeRatio('bigger', 12)).toEqual({
      ratio_to_ref: 12,
      is_reference: false,
    });
    expect(toOdooTypeRatio(12, false)).toEqual({ uom_type: 'bigger', ratio: 12 });
  });

  it('smaller gram 1000 (ref kg)', () => {
    expect(fromOdooTypeRatio('smaller', 1000)).toEqual({
      ratio_to_ref: 0.001,
      is_reference: false,
    });
    expect(toOdooTypeRatio(0.001, false)).toEqual({ uom_type: 'smaller', ratio: 1000 });
  });

  it('ratio < 1 ditolak (cegah balik tipe saat baca ulang)', () => {
    expect(() => fromOdooTypeRatio('bigger', 0.001)).toThrow(/≥ 1/);
    expect(() => fromOdooTypeRatio('smaller', 0.5)).toThrow(/≥ 1/);
  });

  it('reference', () => {
    expect(fromOdooTypeRatio('reference', 1)).toEqual({
      ratio_to_ref: 1,
      is_reference: true,
    });
    expect(toOdooTypeRatio(1, true)).toEqual({ uom_type: 'reference', ratio: 1 });
  });
});

describe('suggestUomCode', () => {
  it('dari nama → kode internal', () => {
    expect(suggestUomCode('Dozens')).toBe('DOZENS');
    expect(suggestUomCode('fl oz (US)')).toBe('FL_OZ_US');
  });
});
