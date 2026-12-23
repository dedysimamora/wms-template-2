import { afterAll, beforeAll, expect, it } from 'vitest';
import {
  addDeliveryLine,
  addReceiptLine,
  addTransferLine,
  createDelivery,
  createReceipt,
  createTransfer,
  getDelivery,
  getReceipt,
  getTransfer,
} from '@wms/application';
import { race, startTestDb, type TestDb } from './harness';

let t: TestDb;
const id = async (sql: string) => (await t.c.pool.query<{ id: string }>(sql)).rows[0]!.id;
beforeAll(async () => {
  t = await startTestDb();
}, 180_000);
afterAll(() => t?.stop());

it.each([
  ['receipt', createReceipt, addReceiptLine, getReceipt],
  ['delivery', createDelivery, addDeliveryLine, getDelivery],
  ['transfer', createTransfer, addTransferLine, getTransfer],
] as const)('%s: scan bersamaan produk yang sama → satu baris', async (_n, create, add, get) => {
  const admin = await id(`SELECT id FROM app_user WHERE username='admin'`);
  const warehouse_id = await id(`SELECT id FROM warehouse WHERE code='WH1'`);
  const bolt = await id(`SELECT id FROM product WHERE barcode='TEST-BOLT-M8'`);
  const oil = await id(`SELECT id FROM product WHERE barcode='TEST-OIL-1L'`);
  const doc = await create(t.c.uow, admin, { warehouse_id });
  const scan = (product_id: string) => add(t.c.uow, admin, doc.id, { product_id, qty: 1 });
  expect(await race<unknown>(5, () => scan(bolt))).toEqual(Array(5).fill('OK'));
  await scan(oil);
  const { lines } = await get(t.c.uow, admin, doc.id);
  expect(lines.map((l) => [l.product.id, Number(l.qty), Number(l.qty_base)]).sort()).toEqual(
    [
      [bolt, 5, 5],
      [oil, 1, 1],
    ].sort(),
  );
  const { rows } = await t.c.pool.query(
    `SELECT action, count(*)::int AS n FROM audit_log
     WHERE entity='operation_line' AND entity_id = ANY($1) GROUP BY 1 ORDER BY 1`,
    [lines.map((l) => l.id)],
  );
  expect(rows).toEqual([
    { action: 'CREATE', n: 2 },
    { action: 'UPDATE', n: 4 },
  ]);
});
