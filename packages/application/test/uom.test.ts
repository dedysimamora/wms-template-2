import { describe, expect, it } from 'vitest';
import { convertUom, createUom, createUomCategory, deleteUom, listUom } from '../src';
import { uow, world } from './fakes';

async function reason(p: Promise<unknown>) {
  try {
    await p;
    return 'OK';
  } catch (e) {
    const err = e as { code?: string; reason?: string };
    return `${err.code}/${err.reason ?? ''}`;
  }
}

describe('master_uom', () => {
  it('convert KG → G (smaller ratio Odoo)', async () => {
    const d = uow(world());
    await createUom(d, 'u1', {
      code: 'G',
      name: 'Gram',
      category_id: 'cat-weight',
      uom_type: 'smaller',
      ratio: 1000,
    });
    const r = await convertUom(d, 'u1', { qty: 2, from_code: 'KG', to_code: 'G' });
    expect(r.result).toBe('2000');
  });

  it('convert beda kategori → CATEGORY_MISMATCH', async () => {
    const d = uow(world());
    expect(await reason(convertUom(d, 'u1', { qty: 1, from_code: 'PCS', to_code: 'KG' }))).toBe(
      'BUSINESS_RULE/CATEGORY_MISMATCH',
    );
  });

  it('referensi kedua di kategori sama → INVALID_REFERENCE', async () => {
    const d = uow(world());
    expect(
      await reason(
        createUom(d, 'u1', {
          code: 'UNIT2',
          name: 'Unit 2',
          category_id: 'cat-unit',
          uom_type: 'reference',
          ratio: 1,
        }),
      ),
    ).toBe('BUSINESS_RULE/INVALID_REFERENCE');
  });

  it('referensi wajib rasio 1', async () => {
    const d = uow(world());
    const cat = await createUomCategory(d, 'u1', { code: 'TIME', name: 'Time' });
    expect(
      await reason(
        createUom(d, 'u1', {
          code: 'HOUR',
          name: 'Hour',
          category_id: cat.id,
          uom_type: 'reference',
          ratio: 60,
        }),
      ),
    ).toBe('BUSINESS_RULE/INVALID_REFERENCE');
  });

  it('auditor hanya view; staff tanpa akses', async () => {
    const d = uow(world());
    expect(
      (await listUom(d, 'u3', { page: 1, per_page: 50, active: undefined })).total,
    ).toBeGreaterThan(0);
    expect(await reason(listUom(d, 'u2', { page: 1, per_page: 50, active: undefined }))).toBe(
      'FORBIDDEN/',
    );
  });

  it('hapus referensi saat masih ada sibling → INVALID_REFERENCE', async () => {
    const d = uow(world());
    await createUom(d, 'u1', {
      code: 'DOZEN',
      name: 'Dozen',
      category_id: 'cat-unit',
      uom_type: 'bigger',
      ratio: 12,
    });
    expect(await reason(deleteUom(d, 'u1', 'uom-pcs'))).toBe('BUSINESS_RULE/INVALID_REFERENCE');
  });
});
