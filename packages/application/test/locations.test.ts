import { describe, expect, it } from 'vitest';
import {
  createLocation,
  deleteLocation,
  listLocations,
  updateLocation,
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

describe('locations', () => {
  it('list fisik default; include_system menampilkan virtual', async () => {
    const w = world();
    const phys = await listLocations(uow(w), 'u1', {
      page: 1,
      per_page: 50,
      include_system: false,
      is_usable: undefined,
    });
    expect(phys.rows.every((r) => !r.is_system)).toBe(true);
    const all = await listLocations(uow(w), 'u1', {
      page: 1,
      per_page: 50,
      include_system: true,
      is_usable: undefined,
    });
    expect(all.rows.some((r) => r.is_system)).toBe(true);
  });

  it('create STOCK di gudang; tolak kode duplikat', async () => {
    const w = world();
    const created = await createLocation(uow(w), 'u1', {
      warehouse_id: 'wh-1',
      code: 'B-01-01-01',
      type: 'STOCK',
      is_usable: true,
    });
    expect(created.code).toBe('B-01-01-01');
    expect(
      await reason(
        createLocation(uow(w), 'u1', {
          warehouse_id: 'wh-1',
          code: 'A-01-01-01',
          type: 'STOCK',
          is_usable: true,
        }),
      ),
    ).toBe('CONFLICT/CODE_TAKEN');
  });

  it('lokasi sistem tidak bisa diubah/hapus', async () => {
    const w = world();
    expect(await reason(updateLocation(uow(w), 'u1', 'loc-sys-sup', { is_usable: false }))).toBe(
      'BUSINESS_RULE/SYSTEM_LOCATION',
    );
    expect(await reason(deleteLocation(uow(w), 'u1', 'loc-sys-sup'))).toBe(
      'BUSINESS_RULE/SYSTEM_LOCATION',
    );
  });

  it('hapus fisik tanpa anak = hard delete', async () => {
    const w = world();
    expect(await reason(deleteLocation(uow(w), 'u1', 'loc-stock-1'))).toBe('OK');
    expect(w.locations.find((l) => l.id === 'loc-stock-1')).toBeUndefined();
  });
});
