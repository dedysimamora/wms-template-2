import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createProduct,
  createUser,
  effectiveMenuAccess,
  findProductOption,
  listBinOptions,
  listProducts,
  listRoles,
} from '@wms/application';
import type { DomainError } from '@wms/domain';
import { race, startTestDb, type TestDb } from './harness';

/** Master Data → Products dengan SQL nyata: Product ID otomatis, RBAC seed, barcode unik, file. */
let t: TestDb;
let uploads: string;
let admin: string;
let staff: string;
const reason = (p: Promise<unknown>) =>
  p.then(
    () => 'OK',
    (e: DomainError) => `${e.code}/${e.reason ?? ''}`,
  );
const idOf = async (u: string) =>
  (await t.c.pool.query<{ id: string }>(`SELECT id FROM app_user WHERE username=$1`, [u])).rows[0]!
    .id;
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const input = { name: 'Air Mineral', uom_code: 'PCS', traceability: 'NONE' as const };

beforeAll(async () => {
  uploads = await mkdtemp(path.join(tmpdir(), 'wms-uploads-'));
  t = await startTestDb({ UPLOAD_DIR: uploads });
  admin = await idOf('admin');
  staff = await idOf('staff');
}, 180_000);
afterAll(async () => {
  await t?.stop();
  await rm(uploads, { recursive: true, force: true });
});

describe('RBAC master_products (= wms-template)', () => {
  it('ADMIN & INV_CONTROLLER penuh; SUPERVISOR & AUDITOR lihat; OPERATOR & STAFF tanpa akses', async () => {
    const roles = await listRoles(t.c.uow, admin);
    const access = async (code: string) => {
      const u = await createUser(t.c.userAdmin, admin, {
        username: `u-${code.toLowerCase()}`,
        password: 'Rahasia12345',
        role_ids: [roles.find((r) => r.code === code)!.id],
      });
      return (await t.c.uow.run((r) => effectiveMenuAccess(r, u.id))).master_products;
    };
    const full = { view: true, create: true, edit: true, delete: true };
    const view = { view: true, create: false, edit: false, delete: false };
    expect((await t.c.uow.run((r) => effectiveMenuAccess(r, admin))).master_products).toEqual(full);
    expect(await access('INV_CONTROLLER')).toEqual(full);
    expect(await access('SUPERVISOR')).toEqual(view);
    expect(await access('AUDITOR')).toEqual(view);
    expect(await access('OPERATOR')).toBeUndefined();
    expect(
      (await t.c.uow.run((r) => effectiveMenuAccess(r, staff))).master_products,
    ).toBeUndefined();
    expect(await reason(createProduct(t.c.products, staff, input))).toBe('FORBIDDEN/');
  });
});

describe('createProduct (SQL nyata)', () => {
  it('Product ID berurutan dari DB, gambar ke disk, URL di DB', async () => {
    const a = await createProduct(t.c.products, admin, input, { bytes: PNG, size: PNG.length });
    const b = await createProduct(t.c.products, admin, { ...input, barcode: 'B-001' });
    expect(a.code).toMatch(/^PRD-\d{6}$/);
    expect(Number(b.code.slice(4))).toBe(Number(a.code.slice(4)) + 1);
    expect(a.uom).toMatchObject({ code: 'PCS', name: 'Pieces' });
    const key = a.picture_url!.replace('/api/v1/files/', '');
    expect((await t.c.files.read(key))?.contentType).toBe('image/png');
  });

  it('barcode paralel dobel → satu sukses, satu 409 BARCODE_TAKEN; file yatim dibersihkan', async () => {
    const before = (await readdir(path.join(uploads, 'products'))).length;
    const res = await race(2, () =>
      createProduct(
        t.c.products,
        admin,
        { ...input, barcode: 'RACE-1' },
        { bytes: PNG, size: PNG.length },
      ),
    );
    expect(res).toEqual(['CONFLICT/BARCODE_TAKEN', 'OK']);
    expect((await readdir(path.join(uploads, 'products'))).length).toBe(before + 1);
  });

  it('UOM tak dikenal → UOM_NOT_FOUND', async () => {
    expect(await reason(createProduct(t.c.products, admin, { ...input, uom_code: 'XYZ' }))).toBe(
      'VALIDATION_ERROR/UOM_NOT_FOUND',
    );
  });
});

describe('listProducts (SQL nyata)', () => {
  const all = { page: 1, per_page: 50 };
  it('filter UOM, traceability, pencarian (kode/nama/barcode), paging & sort', async () => {
    await createProduct(t.c.products, admin, {
      name: 'Gula Pasir 1 kg',
      uom_code: 'KG',
      traceability: 'BATCH',
      barcode: 'GULA-100%',
    });
    await createProduct(t.c.products, admin, {
      name: 'Laptop 14"',
      uom_code: 'PCS',
      traceability: 'SERIAL',
    });
    const kg = await listProducts(t.c.uow, admin, { ...all, uom_code: 'KG' });
    expect(kg.rows.map((p) => p.name)).toEqual(['Gula Pasir 1 kg']);
    expect(kg.total).toBe(1);
    const serial = await listProducts(t.c.uow, admin, { ...all, traceability: 'SERIAL' });
    // Seed mockup juga punya produk SERIAL, jadi yang diperiksa filternya, bukan jumlahnya.
    expect(serial.rows.map((p) => p.name)).toContain('Laptop 14"');
    expect(serial.rows.map((p) => p.name)).not.toContain('Gula Pasir 1 kg');
    expect(serial.rows.every((p) => p.traceability === 'SERIAL')).toBe(true);
    // `%` di input di-escape → bukan wildcard
    expect((await listProducts(t.c.uow, admin, { ...all, q: '100%' })).total).toBe(1);
    expect((await listProducts(t.c.uow, admin, { ...all, q: 'gula' })).total).toBe(1);
    const first = (await listProducts(t.c.uow, admin, { ...all, sort: 'code' })).rows[0]!;
    const page1 = await listProducts(t.c.uow, admin, { page: 1, per_page: 2, sort: 'code' });
    expect(page1.rows).toHaveLength(2);
    expect(page1.rows[0]!.code).toBe(first.code);
    expect(page1.total).toBeGreaterThan(2);
    // default: terbaru dibuat dulu
    expect((await listProducts(t.c.uow, admin, all)).rows[0]!.name).toBe('Laptop 14"');
  });
});

describe('lookup untuk role operasional (SQL nyata, hak dari seed)', () => {
  it('staff: produk dengan kode persis, walau banyak kode lain yang mirip', async () => {
    await createProduct(t.c.products, admin, { ...input, name: 'Pendek', barcode: 'LOOK-1' });
    await createProduct(t.c.products, admin, { ...input, name: 'Panjang', barcode: 'LOOK-10' });
    const find = (code: string) => findProductOption(t.c.uow, staff, { code });
    expect((await find('LOOK-1'))?.name).toBe('Pendek');
    expect(await find('LOOK')).toBeNull();
    expect(await find('LOOK-%')).toBeNull();

    const bolt = (await find('TEST-BOLT-M8'))!; // dari seed
    expect(Object.keys(bolt).sort()).toEqual(['code', 'id', 'name']);
    expect(await find(bolt.code.toLowerCase())).toEqual(bolt);
  });

  it('barcode yang sama dengan Product ID produk lain → produk pemilik barcode', async () => {
    const asli = await createProduct(t.c.products, admin, { ...input, name: 'Asli' });
    await createProduct(t.c.products, admin, { ...input, name: 'Menyamar', barcode: asli.code });
    expect((await findProductOption(t.c.uow, staff, { code: asli.code }))?.name).toBe('Menyamar');
  });

  it('staff: bin STOCK aktif di gudang; daftar master tetap 403', async () => {
    const wh = (await t.c.pool.query<{ id: string }>(`SELECT id FROM warehouse WHERE code='WH1'`))
      .rows[0]!.id;
    const bins = await listBinOptions(t.c.uow, staff, { warehouse_id: wh });
    expect(bins.rows.map((b) => b.code)).toEqual(['A-01-01-01', 'A-01-01-02']);
    expect(bins.total).toBe(2);
    expect(await reason(listProducts(t.c.uow, staff, { page: 1, per_page: 50 }))).toBe(
      'FORBIDDEN/',
    );
  });
});
