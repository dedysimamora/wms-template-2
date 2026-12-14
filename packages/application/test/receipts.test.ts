import { describe, expect, it } from 'vitest';
import {
  addReceiptLine,
  confirmReceipt,
  createReceipt,
  putawayReceiptLine,
  submitReceipt,
} from '../src';
import { uow, world } from './fakes';

function worldWithBolt() {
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
  return w;
}

describe('inbound receipt (NONE)', () => {
  it('alur: buat → baris → submit → putaway → confirm', async () => {
    const w = worldWithBolt();
    const run = uow(w);
    const created = await createReceipt(run, 'u1', { warehouse_id: 'wh-1' });
    expect(created.status).toBe('DRAFT');
    const withLine = await addReceiptLine(run, 'u1', created.id, {
      product_id: 'prod-bolt',
      qty: 10,
    });
    expect(withLine.lines).toHaveLength(1);
    const submitted = await submitReceipt(run, 'u1', created.id);
    expect(submitted.status).toBe('IN_PROGRESS');
    expect(submitted.lines[0]!.hu?.code).toMatch(/^LPN-2026-/);
    const putaway = await putawayReceiptLine(
      run,
      'u1',
      created.id,
      withLine.lines[0]!.id,
      'loc-stock-1',
    );
    expect(putaway.lines[0]!.to_location?.code).toBe('A-01-01-01');
    const done = await confirmReceipt(run, 'u1', created.id);
    expect(done.status).toBe('DONE');
    expect(w.quants).toHaveLength(1);
    expect(Number(w.quants[0]!.qty)).toBe(10);
  });
});
