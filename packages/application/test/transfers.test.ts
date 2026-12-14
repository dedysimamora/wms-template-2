import { describe, expect, it } from 'vitest';
import {
  addTransferLine,
  confirmTransfer,
  createTransfer,
  setTransferLineFrom,
  setTransferLineTo,
} from '../src';
import { uow, world } from './fakes';

function worldWithStock() {
  const w = world();
  w.products.push({
    id: 'prod-bolt',
    code: 'PRD-000099',
    name: 'Bolt M8',
    description: null,
    picture_url: null,
    uom: { id: 'uom-pcs', code: 'PCS', name: 'Pieces' },
    traceability: 'NONE',
    barcode: 'TEST-BOLT-M8',
    created_by: null,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  });
  w.quants.push({
    productId: 'prod-bolt',
    locationId: 'loc-stock-1',
    huId: 'hu-1',
    qty: '10',
  });
  w.hus.push({
    id: 'hu-1',
    code: 'LPN-2026-000001',
    status: 'INTACT',
    productId: 'prod-bolt',
    locationId: 'loc-stock-1',
  });
  return w;
}

describe('internal transfer (NONE)', () => {
  it('alur: buat → baris → from/to → confirm (stok pindah, total sama)', async () => {
    const w = worldWithStock();
    const run = uow(w);
    const created = await createTransfer(run, 'u1', { warehouse_id: 'wh-1' });
    expect(created.status).toBe('DRAFT');
    const withLine = await addTransferLine(run, 'u1', created.id, {
      product_id: 'prod-bolt',
      qty: 10,
    });
    await setTransferLineFrom(run, 'u1', created.id, withLine.lines[0]!.id, {
      location_id: 'loc-stock-1',
    });
    await setTransferLineTo(run, 'u1', created.id, withLine.lines[0]!.id, {
      location_id: 'loc-stock-2',
    });
    const done = await confirmTransfer(run, 'u1', created.id);
    expect(done.status).toBe('DONE');
    expect(w.quants.find((q) => q.locationId === 'loc-stock-1')).toBeUndefined();
    expect(Number(w.quants.find((q) => q.locationId === 'loc-stock-2')?.qty)).toBe(10);
    expect(w.hus[0]!.locationId).toBe('loc-stock-2');
  });
});
