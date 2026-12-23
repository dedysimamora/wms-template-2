import { describe, expect, it } from 'vitest';
import {
  addDeliveryLine,
  addReceiptLine,
  addTransferLine,
  allocateDeliveryLine,
  createDelivery,
  createReceipt,
  createTransfer,
  setTransferLineTo,
} from '../src';
import { uow, world } from './fakes';

function worldWithStock() {
  const w = world();
  for (const id of ['prod-bolt', 'prod-nut'])
    w.products.push({
      id,
      code: id.toUpperCase(),
      name: id,
      description: null,
      picture_url: null,
      uom: { id: 'uom-pcs', code: 'PCS', name: 'Pieces' },
      traceability: 'NONE',
      barcode: null,
      created_by: null,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    });
  w.quants.push({ productId: 'prod-bolt', locationId: 'loc-stock-1', huId: null, qty: '10' });
  return w;
}

describe('scan produk yang sama menambah qty, bukan baris', () => {
  const flows = [
    ['receipt', createReceipt, addReceiptLine],
    ['delivery', createDelivery, addDeliveryLine],
    ['transfer', createTransfer, addTransferLine],
  ] as const;

  it.each(flows)('%s: A, A, B, A → A qty 3 dan B qty 1', async (_n, create, add) => {
    const w = worldWithStock();
    const run = uow(w);
    const { id } = await create(run, 'u1', { warehouse_id: 'wh-1' });
    let doc;
    for (const product_id of ['prod-bolt', 'prod-bolt', 'prod-nut', 'prod-bolt'])
      doc = await add(run, 'u1', id, { product_id, qty: 1 });
    expect(doc!.lines.map((l) => [l.product.id, l.qty, l.qty_base])).toEqual([
      ['prod-bolt', '3', '3'],
      ['prod-nut', '1', '1'],
    ]);
  });

  it('qty desimal dijumlah tanpa sisa pembulatan', async () => {
    const run = uow(worldWithStock());
    const { id } = await createReceipt(run, 'u1', { warehouse_id: 'wh-1' });
    await addReceiptLine(run, 'u1', id, { product_id: 'prod-bolt', qty: 0.1 });
    const doc = await addReceiptLine(run, 'u1', id, { product_id: 'prod-bolt', qty: 0.2 });
    expect(doc.lines.map((l) => l.qty)).toEqual(['0.3']);
  });

  it('delivery: baris yang binnya sudah dipilih tidak ditambah diam-diam', async () => {
    const run = uow(worldWithStock());
    const { id } = await createDelivery(run, 'u1', { warehouse_id: 'wh-1' });
    const line = { product_id: 'prod-bolt', qty: 1 };
    const first = await addDeliveryLine(run, 'u1', id, line);
    await allocateDeliveryLine(run, 'u1', id, first.lines[0]!.id, { location_id: 'loc-stock-1' });
    await addDeliveryLine(run, 'u1', id, line);
    const doc = await addDeliveryLine(run, 'u1', id, line);
    expect(doc.lines.map((l) => [l.from_location?.id, l.qty])).toEqual([
      ['loc-stock-1', '1'],
      [undefined, '2'],
    ]);
  });

  it('transfer: bin tujuan saja sudah cukup untuk mengunci baris', async () => {
    const run = uow(worldWithStock());
    const { id } = await createTransfer(run, 'u1', { warehouse_id: 'wh-1' });
    const line = { product_id: 'prod-bolt', qty: 1 };
    const first = await addTransferLine(run, 'u1', id, line);
    await setTransferLineTo(run, 'u1', id, first.lines[0]!.id, { location_id: 'loc-stock-2' });
    const doc = await addTransferLine(run, 'u1', id, line);
    expect(doc.lines.map((l) => l.qty)).toEqual(['1', '1']);
  });
});
