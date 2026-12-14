import { describe, expect, it } from 'vitest';
import { listStock } from '../src';
import { DomainError } from '@wms/domain';
import { uow, world } from './fakes';

describe('stock on hand', () => {
  it('list quant setelah confirm receipt', async () => {
    const w = world();
    w.quants.push({
      productId: 'prod-bolt',
      locationId: 'loc-stock-1',
      huId: 'hu-1',
      qty: '10',
    });
    w.products.push({
      id: 'prod-bolt',
      code: 'PRD-000001',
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
    w.hus.push({
      id: 'hu-1',
      code: 'LPN-2026-000001',
      status: 'INTACT',
      productId: 'prod-bolt',
      locationId: 'loc-stock-1',
    });

    const { rows } = await listStock(uow(w), 'u1', {
      page: 1,
      per_page: 50,
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]!.qty_base).toBe('10');
    expect(rows[0]!.product.barcode).toBe('TEST-BOLT-M8');
    expect(rows[0]!.hu?.code).toBe('LPN-2026-000001');
  });

  it('user tanpa hak → FORBIDDEN', async () => {
    const w = world();
    w.access.u2 = [];
    try {
      await listStock(uow(w), 'u2', { page: 1, per_page: 50 });
      expect.fail('harusnya forbidden');
    } catch (e) {
      expect(e).toBeInstanceOf(DomainError);
      expect((e as DomainError).code).toBe('FORBIDDEN');
    }
  });
});
