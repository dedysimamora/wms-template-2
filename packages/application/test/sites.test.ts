import { describe, expect, it } from 'vitest';
import {
  createSite,
  createWarehouse,
  deleteSite,
  deleteWarehouse,
  listSites,
  updateSite,
  updateWarehouse,
} from '../src';
import { DomainError } from '@wms/domain';
import { uow, world } from './fakes';

const reason = async (p: Promise<unknown>) => {
  try {
    await p;
    return 'OK';
  } catch (e) {
    if (e instanceof DomainError) return `${e.code}/${e.reason ?? ''}`;
    throw e;
  }
};

describe('sites & warehouses', () => {
  it('list + create site + warehouse', async () => {
    const w = world();
    const list = await listSites(uow(w), 'u1');
    expect(list).toHaveLength(1);
    expect(list[0]!.warehouses).toHaveLength(1);

    const site = await createSite(uow(w), 'u1', {
      code: 'PLANT2',
      name: 'Plant 2',
      address: null,
    });
    expect(site.code).toBe('PLANT2');

    const wh = await createWarehouse(uow(w), 'u1', {
      site_id: site.id,
      code: 'WH2',
      name: 'Warehouse 2',
      timezone: 'Asia/Makassar',
    });
    expect(wh.timezone).toBe('Asia/Makassar');
    expect(w.audit.filter((a) => a.entity === 'warehouse')).toHaveLength(1);
  });

  it('timezone IANA tidak dikenal → VALIDATION_ERROR', async () => {
    const w = world();
    expect(
      await reason(
        createWarehouse(uow(w), 'u1', {
          site_id: 'site-main',
          code: 'WHX',
          name: 'X',
          timezone: 'Not/AZone',
        }),
      ),
    ).toBe('VALIDATION_ERROR/INVALID_TIMEZONE');
  });

  it('enable_multi_site mati → tulis 404; PATCH warehouse tetap boleh', async () => {
    const w = world();
    w.settings.enable_multi_site!.value = 'false';
    expect(await reason(createSite(uow(w), 'u1', { code: 'X', name: 'X' }))).toBe('NOT_FOUND/');
    expect(
      await reason(updateWarehouse(uow(w), 'u1', 'wh-1', { name: 'Renamed WH' })),
    ).toBe('OK');
    expect(w.warehouses.find((x) => x.id === 'wh-1')!.name).toBe('Renamed WH');
  });

  it('hapus site ditolak bila masih punya gudang', async () => {
    const w = world();
    expect(await reason(deleteSite(uow(w), 'u1', 'site-main'))).toBe('CONFLICT/IN_USE');
    // gudang punya lokasi → hapus gudang ditolak; kosongkan lokasi dulu
    w.locations = w.locations.filter((l) => l.warehouse?.id !== 'wh-1');
    await deleteWarehouse(uow(w), 'u1', 'wh-1');
    expect(await reason(deleteSite(uow(w), 'u1', 'site-main'))).toBe('OK');
  });

  it('update site; auditor hanya view', async () => {
    const w = world();
    const after = await updateSite(uow(w), 'u1', 'site-main', { name: 'HQ' });
    expect(after.name).toBe('HQ');
    expect(await reason(createSite(uow(w), 'u3', { code: 'Z', name: 'Z' }))).toBe(
      'FORBIDDEN/',
    );
  });
});
