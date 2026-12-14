import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchBinOptions } from '@/features/master-locations/services/locations';
import { findProductByCode } from '@/features/master-products/services/products';

const api = vi.hoisted(() => vi.fn());
vi.mock('@/services/http', () => ({ api }));

const bolt = { id: 'p3', code: 'PRD-000003', name: 'Bolt M8' };

/** Pencocokan persis diuji di server (`application/test/lookups.test.ts` dan uji integrasi products). */
describe('lookup layar operasi memakai endpoint opsi, bukan daftar master (403 untuk staff)', () => {
  beforeEach(() => api.mockReset());

  it('produk: kode dirapikan dan dikirim utuh, termasuk karakter khusus', async () => {
    api.mockResolvedValue({ data: bolt });
    expect(await findProductByCode(' GULA-100%&+ ')).toBe(bolt);
    const url = new URL(api.mock.calls[0]![0], 'http://x');
    expect(url.pathname).toBe('/api/v1/master/products');
    expect(Object.fromEntries(url.searchParams)).toEqual({ options: 'true', code: 'GULA-100%&+' });
  });
  it('produk: tidak dikenal (null) → undefined', async () => {
    api.mockResolvedValue({ data: null });
    expect(await findProductByCode('TEST-B')).toBeUndefined();
  });
  it('produk: kosong → undefined tanpa memanggil API', async () => {
    expect(await findProductByCode('   ')).toBeUndefined();
    expect(api).not.toHaveBeenCalled();
  });
  it('bin: opsi per gudang', async () => {
    api.mockResolvedValue({ data: [] });
    await fetchBinOptions('wh-1');
    expect(api).toHaveBeenCalledWith('/api/v1/master/locations?options=true&warehouse_id=wh-1');
  });
});
