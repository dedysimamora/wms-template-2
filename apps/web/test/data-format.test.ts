import { describe, expect, it } from 'vitest';
import { OPERATION_STATUSES, QUANT_STATUSES } from '@wms/contracts';
import { STATUS_STYLE } from '@/components/blocks/status-badge';
import { formatQty, looksLikeBarcode, looksLikeThousands } from '@/lib/number';
import en from '@/messages/en.json';
import id from '@/messages/id.json';

describe('formatQty', () => {
  it('pemisah ribuan, tanpa nol ekor', () => {
    expect(formatQty('12400.0000', 'id')).toBe('12.400');
    expect(formatQty('50.5000', 'id')).toBe('50,5');
    expect(formatQty('0.0001', 'id')).toBe('0,0001');
    expect(formatQty('12400.0000', 'en')).toBe('12,400');
  });
  it('nilai terbesar numeric(18,4) tidak dibulatkan', () => {
    expect(formatQty('12345678901234.5678', 'id')).toBe('12.345.678.901.234,5678');
  });
});

describe('looksLikeThousands: qty yang bisa terbaca seribu kali lebih kecil', () => {
  it('menolak bentuk yang sama dengan tampilan ribuan', () => {
    expect(['1.500', '12.000', '1.250.000'].map((s) => looksLikeThousands(s, 'id'))).toEqual([
      true,
      true,
      true,
    ]);
    expect(looksLikeThousands('1,500', 'en')).toBe(true);
  });
  it('desimal dan angka biasa tetap diterima', () => {
    for (const s of ['1500', '1,5', '1.5', '0.125', '1,125', '12.50'])
      expect(looksLikeThousands(s, 'id'), s).toBe(false);
    expect(looksLikeThousands('1.125', 'en')).toBe(false);
  });
});

describe('looksLikeBarcode: barcode yang masuk ke isian qty', () => {
  it('EAN-8, EAN-13, dan qty yang tertempel barcode ditolak', () => {
    for (const s of ['96385074', '8991234567890', '18991234567890'])
      expect(looksLikeBarcode(s), s).toBe(true);
  });
  it('qty biasa diterima', () => {
    for (const s of ['1', '12000', '9999999', '1,5', ''])
      expect(looksLikeBarcode(s), s).toBe(false);
  });
});

describe('status', () => {
  it.each([...OPERATION_STATUSES, ...QUANT_STATUSES])('%s punya gaya dan teks id/en', (s) => {
    expect(STATUS_STYLE).toHaveProperty(s);
    expect(id.status).toHaveProperty(s);
    expect(en.status).toHaveProperty(s);
  });
});
