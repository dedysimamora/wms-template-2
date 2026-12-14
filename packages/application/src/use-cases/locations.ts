/**
 * Use-case menu `master_locations` — Master Data → Locations (FR-MD-5).
 * Lokasi sistem read-only; hapus = hard-delete bila belum dipakai, else soft (is_usable=false).
 */
import { DomainError } from '@wms/domain';
import type {
  BinOptionDto,
  BinOptionQuery,
  LocationCreate,
  LocationListQuery,
  LocationUpdate,
} from '@wms/contracts';
import type { UnitOfWork } from '../ports';
import { authorize, authorizeAnyView } from './authorize';

const MENU = 'master_locations';

export async function listLocations(uow: UnitOfWork, actor: string, q: LocationListQuery) {
  return uow.run(async (r) => {
    await authorize(r, actor, MENU, 'view');
    return r.locations.list(q);
  });
}

/** Batas pilihan di dropdown bin; `total` memberi tahu UI bila ada yang tidak termuat. */
const MAX_BIN_OPTIONS = 200;

/** Lookup bin STOCK aktif satu gudang. Boleh untuk role operasional tanpa hak `master_locations`. */
export async function listBinOptions(uow: UnitOfWork, actor: string, q: BinOptionQuery) {
  return uow.run(async (r) => {
    await authorizeAnyView(r, actor, [
      MENU,
      'inbound_putaway',
      'outbound_picking',
      'internal_transfers',
    ]);
    const { rows, total } = await r.locations.list({
      page: 1,
      per_page: MAX_BIN_OPTIONS,
      type: 'STOCK',
      is_usable: true,
      include_system: false,
      warehouse_id: q.warehouse_id,
    });
    return { rows: rows.map(({ id, code }): BinOptionDto => ({ id, code })), total };
  });
}

export async function getLocation(uow: UnitOfWork, actor: string, id: string) {
  return uow.run(async (r) => {
    await authorize(r, actor, MENU, 'view');
    const row = await r.locations.findById(id);
    if (!row) throw new DomainError('NOT_FOUND', undefined, 'Lokasi tidak ditemukan');
    return row;
  });
}

export async function createLocation(uow: UnitOfWork, actor: string, input: LocationCreate) {
  return uow.run(async (r) => {
    await authorize(r, actor, MENU, 'create');
    if (!(await r.sites.findWarehouseById(input.warehouse_id)))
      throw new DomainError('NOT_FOUND', undefined, 'Gudang tidak ditemukan');
    if (await r.locations.codeExists(input.warehouse_id, input.code))
      throw new DomainError(
        'CONFLICT',
        'CODE_TAKEN',
        `Kode ${input.code} sudah dipakai di gudang ini`,
      );
    if (input.parent_id) {
      const parent = await r.locations.findById(input.parent_id);
      if (!parent || parent.is_system)
        throw new DomainError('NOT_FOUND', undefined, 'Parent tidak ditemukan');
      if (parent.warehouse?.id !== input.warehouse_id)
        throw new DomainError(
          'BUSINESS_RULE',
          'INVALID_PARENT',
          'Parent harus di gudang yang sama',
        );
    }
    const id = await r.locations.insert(input);
    const created = (await r.locations.findById(id))!;
    await r.audit.log({
      userId: actor,
      entity: 'location',
      entityId: id,
      action: 'CREATE',
      after: created,
    });
    return created;
  });
}

export async function updateLocation(
  uow: UnitOfWork,
  actor: string,
  id: string,
  input: LocationUpdate,
) {
  return uow.run(async (r) => {
    await authorize(r, actor, MENU, 'edit');
    if (!(await r.locations.lock(id)))
      throw new DomainError('NOT_FOUND', undefined, 'Lokasi tidak ditemukan');
    const before = (await r.locations.findById(id))!;
    if (before.is_system)
      throw new DomainError('BUSINESS_RULE', 'SYSTEM_LOCATION', 'Lokasi sistem tidak bisa diubah');
    if (input.parent_id !== undefined && input.parent_id !== null) {
      if (input.parent_id === id)
        throw new DomainError('BUSINESS_RULE', 'INVALID_PARENT', 'Parent tidak boleh diri sendiri');
      const parent = await r.locations.findById(input.parent_id);
      if (!parent || parent.is_system)
        throw new DomainError('NOT_FOUND', undefined, 'Parent tidak ditemukan');
      if (parent.warehouse?.id !== before.warehouse?.id)
        throw new DomainError(
          'BUSINESS_RULE',
          'INVALID_PARENT',
          'Parent harus di gudang yang sama',
        );
    }
    if (input.type !== undefined && before.used)
      throw new DomainError(
        'CONFLICT',
        'IN_USE',
        'Tipe tidak bisa diubah — lokasi sudah punya anak/histori',
      );
    await r.locations.update(id, input);
    const after = (await r.locations.findById(id))!;
    await r.audit.log({
      userId: actor,
      entity: 'location',
      entityId: id,
      action: 'UPDATE',
      before,
      after,
    });
    return after;
  });
}

export async function deleteLocation(uow: UnitOfWork, actor: string, id: string) {
  return uow.run(async (r) => {
    await authorize(r, actor, MENU, 'delete');
    if (!(await r.locations.lock(id)))
      throw new DomainError('NOT_FOUND', undefined, 'Lokasi tidak ditemukan');
    const before = (await r.locations.findById(id))!;
    if (before.is_system)
      throw new DomainError('BUSINESS_RULE', 'SYSTEM_LOCATION', 'Lokasi sistem tidak bisa dihapus');
    if (await r.locations.inUse(id)) {
      // Soft-delete: nonaktifkan (FR-MD-8) bila masih punya anak — stok nanti ikut di sini.
      if (!before.is_usable)
        throw new DomainError('CONFLICT', 'IN_USE', 'Lokasi masih punya anak/histori');
      await r.locations.update(id, { is_usable: false });
      const after = (await r.locations.findById(id))!;
      await r.audit.log({
        userId: actor,
        entity: 'location',
        entityId: id,
        action: 'UPDATE',
        before,
        after,
      });
      return { id, deleted: false, deactivated: true };
    }
    await r.locations.delete(id);
    await r.audit.log({
      userId: actor,
      entity: 'location',
      entityId: id,
      action: 'DELETE',
      before,
    });
    return { id, deleted: true, deactivated: false };
  });
}
