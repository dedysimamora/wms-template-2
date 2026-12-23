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

describe('LPN saat delivery (D-30)', () => {
  /** Delivery dengan satu baris per qty, semuanya dari bin loc-stock-1. */
  async function deliver(w: ReturnType<typeof worldWithStock>, ...qtys: number[]) {
    const run = uow(w);
    const { id } = await createDelivery(run, 'u1', { warehouse_id: 'wh-1' });
    for (const qty of qtys) {
      const d = await addDeliveryLine(run, 'u1', id, { product_id: 'prod-bolt', qty });
      await allocateDeliveryLine(run, 'u1', id, d.lines.at(-1)!.id, { location_id: 'loc-stock-1' });
    }
    await markDeliveryReady(run, 'u1', id);
    await confirmDelivery(run, 'u1', id);
  }

  it('diambil sebagian: LPN tetap di binnya, ledger tanpa LPN', async () => {
    const w = worldWithStock();
    await deliver(w, 3);
    expect(w.hus[0]).toMatchObject({ status: 'INTACT', locationId: 'loc-stock-1' });
    expect(w.quants).toMatchObject([{ huId: 'hu-1', qty: '7' }]);
    expect(w.moves).toMatchObject([{ huId: null, qty: '3' }]);
  });

  it('seluruh isi: LPN SHIPPED tanpa lokasi, ledger menyebut LPN', async () => {
    const w = worldWithStock();
    await deliver(w, 10);
    expect(w.hus[0]).toMatchObject({ status: 'SHIPPED', locationId: null });
    expect(w.moves).toMatchObject([{ huId: 'hu-1', qty: '10' }]);
  });

  it('dua baris menghabiskan satu LPN: tetap dihitung utuh', async () => {
    const w = worldWithStock();
    await deliver(w, 6, 4);
    expect(w.hus[0]!.status).toBe('SHIPPED');
    expect(w.moves.map((m) => m.huId)).toEqual(['hu-1', 'hu-1']);
  });
});
