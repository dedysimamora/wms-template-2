import { afterAll, beforeAll, expect, it } from 'vitest';
import {
  addDeliveryLine,
  addReceiptLine,
  addTransferLine,
  allocateDeliveryLine,
  confirmDelivery,
  confirmReceipt,
  confirmTransfer,
  createDelivery,
  createProduct,
  createReceipt,
  createTransfer,
  markDeliveryReady,
  putawayReceiptLine,
  setTransferLineFrom,
  setTransferLineTo,
  submitReceipt,
} from '@wms/application';
import { startTestDb, type TestDb } from './harness';

/** Ledger dengan SQL nyata: produk bersatuan gram, semua dokumen diisi dalam kilogram. */
let t: TestDb;
beforeAll(async () => {
  t = await startTestDb();
}, 180_000);
afterAll(() => t?.stop());

it('receipt → transfer → delivery dalam KG: ledger dalam G dan jumlahnya sama dengan stok', async () => {
  const q = async <T extends object>(text: string, params: unknown[] = []) =>
    (await t.c.pool.query<T>(text, params)).rows;
  const idOf = async (text: string) => (await q<{ id: string }>(text))[0]!.id;
  const run = t.c.uow;
  const admin = await idOf(`SELECT id FROM app_user WHERE username='admin'`);
  const warehouse_id = await idOf(`SELECT id FROM warehouse WHERE code='WH1'`);
  const binA = await idOf(`SELECT id FROM location WHERE code='A-01-01-01'`);
  const binB = await idOf(`SELECT id FROM location WHERE code='A-01-01-02'`);
  const uom_id = await idOf(`SELECT id FROM uom WHERE code='KG'`);
  const { id: product_id } = await createProduct(t.c.products, admin, {
    name: 'Gula',
    uom_code: 'G',
    traceability: 'NONE',
  });

  const rcv = await createReceipt(run, admin, { warehouse_id });
  const r = await addReceiptLine(run, admin, rcv.id, { product_id, qty: 1.5, uom_id });
  await submitReceipt(run, admin, rcv.id);
  await putawayReceiptLine(run, admin, rcv.id, r.lines[0]!.id, binA);
  await confirmReceipt(run, admin, rcv.id);

  const trf = await createTransfer(run, admin, { warehouse_id });
  const m = await addTransferLine(run, admin, trf.id, { product_id, qty: 0.5, uom_id });
  await setTransferLineFrom(run, admin, trf.id, m.lines[0]!.id, { location_id: binA });
  await setTransferLineTo(run, admin, trf.id, m.lines[0]!.id, { location_id: binB });
  await confirmTransfer(run, admin, trf.id);

  const dlv = await createDelivery(run, admin, { warehouse_id });
  const d = await addDeliveryLine(run, admin, dlv.id, { product_id, qty: 0.25, uom_id });
  await allocateDeliveryLine(run, admin, dlv.id, d.lines[0]!.id, { location_id: binB });
  await markDeliveryReady(run, admin, dlv.id);
  await confirmDelivery(run, admin, dlv.id);

  expect(
    await q(
      `SELECT m.qty::float AS qty, u.code AS uom FROM stock_move m JOIN uom u ON u.id = m.uom_id
       WHERE m.product_id = $1 ORDER BY m.moved_at`,
      [product_id],
    ),
  ).toEqual([
    { qty: 1500, uom: 'G' },
    { qty: 500, uom: 'G' },
    { qty: 250, uom: 'G' },
  ]);

  const stock = [
    { bin: 'A-01-01-01', qty: 1000 },
    { bin: 'A-01-01-02', qty: 250 },
  ];
  expect(
    await q(
      `SELECT l.code AS bin, q.qty::float AS qty FROM quant q JOIN location l ON l.id = q.location_id
       WHERE q.product_id = $1 ORDER BY 1`,
      [product_id],
    ),
  ).toEqual(stock);
  // Stok tiap bin = masuk dikurangi keluar di ledger.
  expect(
    await q(
      `SELECT l.code AS bin,
              sum(CASE WHEN m.to_location_id = l.id THEN m.qty ELSE -m.qty END)::float AS qty
       FROM stock_move m JOIN location l ON l.id IN (m.from_location_id, m.to_location_id)
       WHERE m.product_id = $1 AND l.type = 'STOCK' GROUP BY 1 ORDER BY 1`,
      [product_id],
    ),
  ).toEqual(stock);
});
