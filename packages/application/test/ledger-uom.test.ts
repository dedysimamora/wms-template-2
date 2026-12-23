import { beforeEach, describe, expect, it } from 'vitest';
import {
  addDeliveryLine,
  addReceiptLine,
  addTransferLine,
  allocateDeliveryLine,
  confirmDelivery,
  confirmReceipt,
  confirmTransfer,
  createDelivery,
  createReceipt,
  createTransfer,
  markDeliveryReady,
  putawayReceiptLine,
  setTransferLineFrom,
  setTransferLineTo,
  submitReceipt,
} from '../src';
import { uow, world } from './fakes';

/** Produk bersatuan gram, baris dokumen dalam kilogram: ledger mencatat qty DAN satuan base (gram). */
describe('satuan ledger = UOM produk, bukan UOM baris', () => {
  const line = { product_id: 'prod-gula', qty: 1.5, uom_id: 'uom-kg' };
  let w: ReturnType<typeof world>;

  beforeEach(() => {
    w = world();
    const kg = w.uoms.find((u) => u.id === 'uom-kg')!;
    w.uoms.push({ ...kg, id: 'uom-g', code: 'G', name: 'Gram', ratio_to_ref: '0.001' });
    w.products.push({
      id: 'prod-gula',
      code: 'PRD-000098',
      name: 'Gula',
      description: null,
      picture_url: null,
      uom: { id: 'uom-g', code: 'G', name: 'Gram' },
      traceability: 'NONE',
      barcode: null,
      created_by: null,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    });
  });
  const stock = () =>
    w.quants.push({
      productId: 'prod-gula',
      locationId: 'loc-stock-1',
      huId: null,
      qty: '2000',
    });

  it('receipt', async () => {
    const run = uow(w);
    const { id } = await createReceipt(run, 'u1', { warehouse_id: 'wh-1' });
    const { lines } = await addReceiptLine(run, 'u1', id, line);
    expect(lines[0]!.uom.code).toBe('KG'); // dokumen tetap memakai satuan yang diisi
    await submitReceipt(run, 'u1', id);
    await putawayReceiptLine(run, 'u1', id, lines[0]!.id, 'loc-stock-1');
    await confirmReceipt(run, 'u1', id);
    expect(w.moves.map((m) => [Number(m.qty), m.uomId])).toEqual([[1500, 'uom-g']]);
  });

  it('delivery', async () => {
    stock();
    const run = uow(w);
    const { id } = await createDelivery(run, 'u1', { warehouse_id: 'wh-1' });
    const { lines } = await addDeliveryLine(run, 'u1', id, line);
    await allocateDeliveryLine(run, 'u1', id, lines[0]!.id, { location_id: 'loc-stock-1' });
    await markDeliveryReady(run, 'u1', id);
    await confirmDelivery(run, 'u1', id);
    expect(w.moves.map((m) => [Number(m.qty), m.uomId])).toEqual([[1500, 'uom-g']]);
  });

  it('transfer', async () => {
    stock();
    const run = uow(w);
    const { id } = await createTransfer(run, 'u1', { warehouse_id: 'wh-1' });
    const { lines } = await addTransferLine(run, 'u1', id, line);
    await setTransferLineFrom(run, 'u1', id, lines[0]!.id, { location_id: 'loc-stock-1' });
    await setTransferLineTo(run, 'u1', id, lines[0]!.id, { location_id: 'loc-stock-2' });
    await confirmTransfer(run, 'u1', id);
    expect(w.moves.map((m) => [Number(m.qty), m.uomId])).toEqual([[1500, 'uom-g']]);
  });
});
