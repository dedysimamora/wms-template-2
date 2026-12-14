import { describe, expect, it } from 'vitest';
import {
  addDeliveryLine,
  allocateDeliveryLine,
  confirmDelivery,
  createDelivery,
  markDeliveryReady,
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

describe('outbound delivery (NONE)', () => {
  it('alur: buat → baris → allocate → ready → confirm (stok berkurang)', async () => {
    const w = worldWithStock();
    const run = uow(w);
    const created = await createDelivery(run, 'u1', { warehouse_id: 'wh-1' });
    expect(created.status).toBe('DRAFT');
    const withLine = await addDeliveryLine(run, 'u1', created.id, {
      product_id: 'prod-bolt',
      qty: 4,
    });
    expect(withLine.lines).toHaveLength(1);
    const allocated = await allocateDeliveryLine(run, 'u1', created.id, withLine.lines[0]!.id, {
      location_id: 'loc-stock-1',
    });
    expect(allocated.lines[0]!.from_location?.code).toBe('A-01-01-01');
    const ready = await markDeliveryReady(run, 'u1', created.id);
    expect(ready.status).toBe('READY');
    const done = await confirmDelivery(run, 'u1', created.id);
    expect(done.status).toBe('DONE');
    expect(Number(w.quants[0]!.qty)).toBe(6);
  });
});
