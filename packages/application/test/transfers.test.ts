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

describe('LPN saat transfer (D-19)', () => {
  /** Transfer dengan satu baris per [qty, bin tujuan], semuanya dari bin loc-stock-1. */
  async function transfer(
    w: ReturnType<typeof worldWithStock>,
    ...lines: Array<[qty: number, to: string]>
  ) {
    const run = uow(w);
    const { id } = await createTransfer(run, 'u1', { warehouse_id: 'wh-1' });
    for (const [qty, to] of lines) {
      const lineId = (
        await addTransferLine(run, 'u1', id, { product_id: 'prod-bolt', qty })
      ).lines.at(-1)!.id;
      await setTransferLineFrom(run, 'u1', id, lineId, { location_id: 'loc-stock-1' });
      await setTransferLineTo(run, 'u1', id, lineId, { location_id: to });
    }
    await confirmTransfer(run, 'u1', id);
  }

  it('sebagian: LPN tetap di bin asal, yang pindah menjadi stok tanpa LPN', async () => {
    const w = worldWithStock();
    await transfer(w, [3, 'loc-stock-2']);
    expect(w.hus[0]).toMatchObject({ status: 'INTACT', locationId: 'loc-stock-1' });
    expect(w.quants).toMatchObject([
      { locationId: 'loc-stock-1', huId: 'hu-1', qty: '7' },
      { locationId: 'loc-stock-2', huId: null, qty: '3' },
    ]);
    expect(w.moves).toMatchObject([{ huId: null, toLocationId: 'loc-stock-2' }]);
  });

  it('dua baris membawa seluruh isi ke satu bin: LPN ikut pindah utuh', async () => {
    const w = worldWithStock();
    await transfer(w, [6, 'loc-stock-2'], [4, 'loc-stock-2']);
    expect(w.hus[0]).toMatchObject({ status: 'INTACT', locationId: 'loc-stock-2' });
    expect(w.quants).toMatchObject([{ locationId: 'loc-stock-2', huId: 'hu-1', qty: '10' }]);
  });

  it('isi habis ke dua bin berbeda: LPN EMPTY, tidak berada di dua tempat', async () => {
    const w = worldWithStock();
    const bin2 = w.locations.find((l) => l.id === 'loc-stock-2')!;
    w.locations.push({ ...bin2, id: 'loc-stock-3', code: 'A-01-01-03' });
    await transfer(w, [6, 'loc-stock-2'], [4, 'loc-stock-3']);
    expect(w.hus[0]).toMatchObject({ status: 'EMPTY', locationId: null });
    expect(w.quants.map((q) => q.huId)).toEqual([null, null]);
  });
});
