import { describe, expect, it } from 'vitest';
import type { DomainError } from '@wms/domain';
import {
  createLocation,
  createProduct,
  findProductOption,
  listBinOptions,
  listLocations,
  listProducts,
  listWarehouseOptions,
} from '../src';
import { storage, uow, world } from './fakes';

/**
 * Lookup lintas menu: role operasional (u2 = STAFF) mengisi dokumen tanpa hak Master Data.
 * Yang dibuka hanya data ringkas; daftar lengkapnya tetap 403.
 */
const reason = (p: Promise<unknown>) =>
  p.then(
    () => 'OK',
    (e: DomainError) => `${e.code}/${e.reason ?? ''}`,
  );
const view = { view: true, create: false, edit: false, delete: false };
const onlyMenu = (menuCode: string) => {
  const w = world();
  w.access.u2 = [{ menuCode, ...view }];
  return w;
};

async function withProducts() {
  const w = world();
  const deps = { uow: uow(w), storage: storage(w) };
  const base = { uom_code: 'PCS', traceability: 'NONE' as const };
  await createProduct(deps, 'u1', { ...base, name: 'Bolt M8', barcode: 'TEST-BOLT-M8' });
  await createProduct(deps, 'u1', { ...base, name: 'Tanpa Barcode' });
  // Barcode yang kebetulan sama dengan Product ID produk lain.
  await createProduct(deps, 'u1', { ...base, name: 'Barcode Menyamar', barcode: 'PRD-000002' });
  return w;
}

describe('findProductOption', () => {
  it('staff: barcode persis → hanya id, kode, dan nama', async () => {
    const w = await withProducts();
    expect(await findProductOption(uow(w), 'u2', { code: 'TEST-BOLT-M8' })).toEqual({
      id: 'p1',
      code: 'PRD-000001',
      name: 'Bolt M8',
    });
  });
  it('kode yang hanya mirip, atau nama produk → null', async () => {
    const w = await withProducts();
    for (const code of ['TEST-BOLT', 'test-bolt-m8', 'Bolt M8'])
      expect(await findProductOption(uow(w), 'u2', { code }), code).toBeNull();
  });
  it('Product ID diterima tanpa peduli huruf besar/kecil; barcode persis didahulukan', async () => {
    const w = await withProducts();
    const name = async (code: string) =>
      (await findProductOption(uow(w), 'u2', { code }))?.name ?? null;
    expect(await name('prd-000001')).toBe('Bolt M8');
    expect(await name('PRD-000002')).toBe('Barcode Menyamar');
  });
  it('cukup lihat di satu menu pemakai; menu lain → FORBIDDEN', async () => {
    const q = { code: 'X' };
    for (const m of ['inbound_receipts', 'outbound_picking', 'internal_transfers'])
      expect(await reason(findProductOption(uow(onlyMenu(m)), 'u2', q)), m).toBe('OK');
    for (const m of ['inventory_stock', 'outbound_deliveries', 'admin_users'])
      expect(await reason(findProductOption(uow(onlyMenu(m)), 'u2', q)), m).toBe('FORBIDDEN/');
  });
  it('user nonaktif → FORBIDDEN', async () => {
    const w = await withProducts();
    w.users.find((u) => u.id === 'u2')!.status = 'INACTIVE';
    expect(await reason(findProductOption(uow(w), 'u2', { code: 'X' }))).toBe('FORBIDDEN/');
  });
});

describe('listBinOptions', () => {
  it('staff: hanya bin STOCK aktif di gudang itu, berisi id dan kode', async () => {
    const w = world();
    const add = (code: string, type: 'STOCK' | 'DOCK', is_usable = true) =>
      createLocation(uow(w), 'u1', { warehouse_id: 'wh-1', code, type, is_usable });
    const bin = await add('Z-01', 'STOCK');
    await add('Z-02', 'STOCK', false);
    await add('Z-DOCK', 'DOCK');
    const { rows, total } = await listBinOptions(uow(w), 'u2', { warehouse_id: 'wh-1' });
    expect(rows).toContainEqual({ id: bin.id, code: 'Z-01' });
    expect(rows.map((r) => r.code)).not.toContain('Z-02');
    expect(rows.map((r) => r.code)).not.toContain('Z-DOCK');
    expect(total).toBe(rows.length);
    expect((await listBinOptions(uow(w), 'u2', { warehouse_id: 'wh-lain' })).rows).toEqual([]);
  });
  it('cukup lihat di satu menu pemakai; menu lain → FORBIDDEN', async () => {
    const q = { warehouse_id: 'wh-1' };
    for (const m of ['inbound_putaway', 'outbound_picking', 'internal_transfers'])
      expect(await reason(listBinOptions(uow(onlyMenu(m)), 'u2', q)), m).toBe('OK');
    for (const m of ['inventory_stock', 'inbound_receipts'])
      expect(await reason(listBinOptions(uow(onlyMenu(m)), 'u2', q)), m).toBe('FORBIDDEN/');
  });
});

it('lookup tidak membuka daftar master: staff tetap FORBIDDEN', async () => {
  const w = world();
  const q = { page: 1, per_page: 50 };
  expect(await reason(listProducts(uow(w), 'u2', q))).toBe('FORBIDDEN/');
  expect(
    await reason(
      listLocations(uow(w), 'u2', { ...q, include_system: false, is_usable: undefined }),
    ),
  ).toBe('FORBIDDEN/');
});

it('opsi gudang: role yang hanya punya Picking atau Transfer bisa membuat dokumen', async () => {
  for (const m of ['outbound_picking', 'internal_transfers'])
    expect(await reason(listWarehouseOptions(uow(onlyMenu(m)), 'u2')), m).toBe('OK');
  expect(await reason(listWarehouseOptions(uow(onlyMenu('admin_users')), 'u2'))).toBe('FORBIDDEN/');
});
