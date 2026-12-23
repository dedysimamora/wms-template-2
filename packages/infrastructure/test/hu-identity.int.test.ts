import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  addDeliveryLine,
  addTransferLine,
  allocateDeliveryLine,
  confirmDelivery,
  confirmTransfer,
  createDelivery,
  createProduct,
  createTransfer,
  markDeliveryReady,
  setTransferLineFrom,
  setTransferLineTo,
} from '@wms/application';
import { race, startTestDb, type TestDb } from './harness';

/** Aturan LPN utuh (D-19, D-30) dengan SQL nyata: quant, ledger, dan handling_unit setelah confirm. */
let t: TestDb;
let admin: string;
let wh: string;
let binA: string;
let binB: string;
let productId: string;
let huId: string;
let n = 0;

const q = async <T extends object>(text: string, params: unknown[] = []) =>
  (await t.c.pool.query<T>(text, params)).rows;
const idOf = async (text: string) => (await q<{ id: string }>(text))[0]!.id;

beforeAll(async () => {
  t = await startTestDb();
  admin = await idOf(`SELECT id FROM app_user WHERE username='admin'`);
  wh = await idOf(`SELECT id FROM warehouse WHERE code='WH1'`);
  binA = await idOf(`SELECT id FROM location WHERE code='A-01-01-01'`);
  binB = await idOf(`SELECT id FROM location WHERE code='A-01-01-02'`);
}, 180_000);
afterAll(() => t?.stop());

/** Tiap tes memakai produk baru dengan satu LPN berisi 100 di bin A. */
beforeEach(async () => {
  n += 1;
  productId = (
    await createProduct(t.c.products, admin, {
      name: `Uji LPN ${n}`,
      uom_code: 'PCS',
      traceability: 'NONE',
    })
  ).id;
  huId = (
    await q<{ id: string }>(
      `INSERT INTO handling_unit (code, hu_type, product_id, location_id, status)
       VALUES ($1, 'PALLET', $2, $3, 'INTACT') RETURNING id`,
      [`UJI-LPN-${n}`, productId, binA],
    )
  )[0]!.id;
  await q(`INSERT INTO quant (product_id, location_id, hu_id, qty) VALUES ($1, $2, $3, 100)`, [
    productId,
    binA,
    huId,
  ]);
});

async function readyDelivery(...qtys: number[]) {
  const { id } = await createDelivery(t.c.uow, admin, { warehouse_id: wh });
  // Bin dipilih sebelum baris berikutnya: baris tanpa bin akan digabung (`findMergeLine`).
  for (const qty of qtys) {
    const { lines } = await addDeliveryLine(t.c.uow, admin, id, { product_id: productId, qty });
    const line = lines.find((l) => !l.from_location)!;
    await allocateDeliveryLine(t.c.uow, admin, id, line.id, { location_id: binA });
  }
  await markDeliveryReady(t.c.uow, admin, id);
  return id;
}

async function transfer(qty: number) {
  const { id } = await createTransfer(t.c.uow, admin, { warehouse_id: wh });
  const { lines } = await addTransferLine(t.c.uow, admin, id, { product_id: productId, qty });
  await setTransferLineFrom(t.c.uow, admin, id, lines[0]!.id, { location_id: binA });
  await setTransferLineTo(t.c.uow, admin, id, lines[0]!.id, { location_id: binB });
  await confirmTransfer(t.c.uow, admin, id);
}

const hu = async () =>
  (
    await q<{ status: string; loc: string | null }>(
      `SELECT h.status, l.code AS loc FROM handling_unit h
       LEFT JOIN location l ON l.id = h.location_id WHERE h.id = $1`,
      [huId],
    )
  )[0];
const stock = () =>
  q<{ bin: string; lpn: boolean; qty: number }>(
    `SELECT l.code AS bin, (q.hu_id IS NOT NULL) AS lpn, q.qty::float AS qty
     FROM quant q JOIN location l ON l.id = q.location_id WHERE q.product_id = $1 ORDER BY 1, 2`,
    [productId],
  );
const ledger = () =>
  q<{ lpn: boolean; qty: number }>(
    `SELECT (hu_id IS NOT NULL) AS lpn, qty::float AS qty FROM stock_move WHERE product_id = $1 ORDER BY 1, 2`,
    [productId],
  );

describe('delivery', () => {
  it('sebagian lalu sisanya: LPN baru SHIPPED saat seluruh sisa isinya keluar', async () => {
    await confirmDelivery(t.c.uow, admin, await readyDelivery(3));
    expect(await hu()).toEqual({ status: 'INTACT', loc: 'A-01-01-01' });
    expect(await stock()).toEqual([{ bin: 'A-01-01-01', lpn: true, qty: 97 }]);
    expect(await ledger()).toEqual([{ lpn: false, qty: 3 }]);

    await confirmDelivery(t.c.uow, admin, await readyDelivery(57, 40));
    expect(await hu()).toEqual({ status: 'SHIPPED', loc: null });
    expect(await stock()).toEqual([]);
    expect(await ledger()).toEqual([
      { lpn: false, qty: 3 },
      { lpn: true, qty: 40 },
      { lpn: true, qty: 57 },
    ]);
  });

  it('dua delivery paralel atas LPN yang sama: hanya yang terakhir membawa LPN', async () => {
    const ids = [await readyDelivery(60), await readyDelivery(40)];
    expect(await race(2, (i) => confirmDelivery(t.c.uow, admin, ids[i]!))).toEqual(['OK', 'OK']);
    expect(await hu()).toEqual({ status: 'SHIPPED', loc: null });
    expect(await stock()).toEqual([]);
    expect((await ledger()).map((m) => m.lpn)).toEqual([false, true]);
  });
});

describe('transfer', () => {
  it('sebagian: LPN tetap di bin asal; yang pindah menyatu sebagai stok tanpa LPN', async () => {
    await transfer(3);
    await transfer(2);
    expect(await hu()).toEqual({ status: 'INTACT', loc: 'A-01-01-01' });
    expect(await stock()).toEqual([
      { bin: 'A-01-01-01', lpn: true, qty: 95 },
      { bin: 'A-01-01-02', lpn: false, qty: 5 },
    ]);
  });

  it('seluruh isi: LPN ikut pindah bin', async () => {
    await transfer(100);
    expect(await hu()).toEqual({ status: 'INTACT', loc: 'A-01-01-02' });
    expect(await stock()).toEqual([{ bin: 'A-01-01-02', lpn: true, qty: 100 }]);
    expect(await ledger()).toEqual([{ lpn: true, qty: 100 }]);
  });
});
