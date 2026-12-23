import { describe, expect, it } from 'vitest';
import {
  applyScan,
  insertedText,
  isScan,
  plusOne,
  type ScanRow,
} from '@/features/shared/scan-rows';

const A = 'TEST-BOLT-M8';
const B = 'TEST-OIL-1L';

describe('scan tanpa Enter', () => {
  const scans = (...codes: string[]) =>
    codes.reduce<ScanRow[]>(
      (rows, c, i) => applyScan(rows, c, i + 1, 'id').rows,
      [{ id: 0, code: '', qty: '1' }],
    );

  it('kode sama menambah qty, kode lain membuka isian baru', () => {
    expect(scans(A, A, B, A)).toMatchObject([
      { code: A, qty: '3' },
      { code: B, qty: '1' },
    ]);
  });
  it('qty yang diisi sebelum scan dipakai isian kosong itu', () => {
    const { rows, target } = applyScan([{ id: 7, code: '', qty: '5' }], A, 8, 'id');
    expect(rows).toEqual([{ id: 7, code: A, qty: '5' }]);
    expect(target).toBe(7);
  });
  it('qty desimal tetap bisa dibaca form', () => {
    expect([
      plusOne('1,5', 'id'),
      plusOne('1.5', 'en'),
      plusOne('0,1', 'id'),
      plusOne('', 'id'),
    ]).toEqual(['2,5', '2.5', '1,1', '1']);
  });
});

describe('insertedText: teks scan dipisahkan dari isi lama', () => {
  it('di akhir, di awal (awalan kode sama), dan di tengah', () => {
    expect(insertedText(A, A + A)).toBe(A);
    expect(insertedText('TEST-A', 'TEST-BTEST-A')).toBe('TEST-B');
    expect(insertedText('XY', 'X1234Y')).toBe('1234');
    expect(insertedText('', A)).toBe(A);
  });
  it('menghapus atau mengganti isi bukan penambahan', () => {
    expect(insertedText(A, 'TEST')).toBeNull();
    expect(insertedText('ABC', 'XXXXXX')).toBeNull();
  });
});

describe('isScan: scanner atau ketikan orang', () => {
  it('cepat atau masuk sekaligus = scan; mengetik atau terlalu pendek = bukan', () => {
    expect(isScan(A, 60, 'code')).toBe(true);
    expect(isScan(A, 0, 'code')).toBe(true);
    expect(isScan(A, 1200, 'code')).toBe(false);
    expect(isScan('AB', 0, 'code')).toBe(false);
  });
  it('di isian qty: barcode dikenali, angka qty dibiarkan', () => {
    expect(isScan('8991234567890', 50, 'qty')).toBe(true);
    expect(isScan(A, 50, 'qty')).toBe(true);
    expect(isScan('12000', 0, 'qty')).toBe(false);
  });
});
