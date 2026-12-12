/**
 * Use-case menu `master_sites` — Master Data → Sites & Warehouses (FR-MD-4, FR-MD-11).
 * Tulis (kecuali PATCH warehouse) → 404 bila `enable_multi_site` mati (m4 I-53).
 */
import {
  assertIanaTimezone,
  can,
  DomainError,
  isDomainError,
  mergeMenuAccess,
  toPermissionMap,
} from '@wms/domain';
import type {
  SiteCreate,
  SiteUpdate,
  WarehouseCreate,
  WarehouseUpdate,
} from '@wms/contracts';
import type { Repos, UnitOfWork } from '../ports';
import { authorize, isTrue, permissionsOf } from './authorize';

const MENU = 'master_sites';

async function requireMultiSite(r: Repos) {
  const s = await r.settings.all();
  if (!isTrue(s.enable_multi_site?.value))
    throw new DomainError('NOT_FOUND', undefined, 'Multi-site tidak aktif');
}

function parseTimezone(tz: string) {
  try {
    assertIanaTimezone(tz);
  } catch (e) {
    throw new DomainError(
      'VALIDATION_ERROR',
      'INVALID_TIMEZONE',
      e instanceof Error ? e.message : 'Zona waktu tidak valid',
    );
  }
}

/**
 * PATCH warehouse (I-53 / FR-MD-11): edit `master_sites` ATAU `config_settings`.
 * Saat `enable_multi_site` mati, menu master_sites hilang dari akses efektif —
 * tetap izinkan bila role punya hak master_sites (mentah) atau config_settings.
 */
async function authorizeWarehousePatch(r: Repos, actor: string) {
  const effective = await permissionsOf(r, actor);
  if (can(effective, MENU, 'edit') || can(effective, 'config_settings', 'edit')) return;
  const rows = await r.access.menuAccessRows(actor);
  const raw = toPermissionMap(mergeMenuAccess(rows));
  if (can(raw, MENU, 'edit')) return;
  throw new DomainError('FORBIDDEN', undefined, `Tidak berhak edit pada ${MENU}`);
}

/** List site (+ warehouses). Juga terbuka bagi view `config_settings` (api-design §3.3). */
export async function listSites(uow: UnitOfWork, actor: string) {
  return uow.run(async (r) => {
    try {
      await authorize(r, actor, MENU, 'view');
    } catch (e) {
      if (!isDomainError(e) || e.code !== 'FORBIDDEN') throw e;
      await authorize(r, actor, 'config_settings', 'view');
    }
    return r.sites.listSites();
  });
}

export async function getSite(uow: UnitOfWork, actor: string, id: string) {
  return uow.run(async (r) => {
    await authorize(r, actor, MENU, 'view');
    const row = await r.sites.findSiteById(id);
    if (!row) throw new DomainError('NOT_FOUND', undefined, 'Site tidak ditemukan');
    return row;
  });
}

export async function createSite(uow: UnitOfWork, actor: string, input: SiteCreate) {
  return uow.run(async (r) => {
    await requireMultiSite(r);
    await authorize(r, actor, MENU, 'create');
    if (await r.sites.siteCodeExists(input.code))
      throw new DomainError('CONFLICT', 'CODE_TAKEN', `Kode site ${input.code} sudah dipakai`);
    const id = await r.sites.insertSite(input);
    const created = (await r.sites.findSiteById(id))!;
    await r.audit.log({
      userId: actor,
      entity: 'site',
      entityId: id,
      action: 'CREATE',
      after: created,
    });
    return created;
  });
}

export async function updateSite(
  uow: UnitOfWork,
  actor: string,
  id: string,
  input: SiteUpdate,
) {
  return uow.run(async (r) => {
    await requireMultiSite(r);
    await authorize(r, actor, MENU, 'edit');
    if (!(await r.sites.lockSite(id)))
      throw new DomainError('NOT_FOUND', undefined, 'Site tidak ditemukan');
    const before = (await r.sites.findSiteById(id))!;
    await r.sites.updateSite(id, input);
    const after = (await r.sites.findSiteById(id))!;
    await r.audit.log({
      userId: actor,
      entity: 'site',
      entityId: id,
      action: 'UPDATE',
      before,
      after,
    });
    return after;
  });
}

export async function deleteSite(uow: UnitOfWork, actor: string, id: string) {
  return uow.run(async (r) => {
    await requireMultiSite(r);
    await authorize(r, actor, MENU, 'delete');
    if (!(await r.sites.lockSite(id)))
      throw new DomainError('NOT_FOUND', undefined, 'Site tidak ditemukan');
    const before = (await r.sites.findSiteById(id))!;
    if ((await r.sites.countWarehousesBySite(id)) > 0)
      throw new DomainError('CONFLICT', 'IN_USE', 'Site masih punya gudang');
    await r.sites.deleteSite(id);
    await r.audit.log({
      userId: actor,
      entity: 'site',
      entityId: id,
      action: 'DELETE',
      before,
    });
    return { id, deleted: true };
  });
}

/** Lookup gudang (tanpa gate enable_multi_site). Juga untuk lokasi / inventory / inbound. */
export async function listWarehouseOptions(uow: UnitOfWork, actor: string) {
  return uow.run(async (r) => {
    const menus = [MENU, 'master_locations', 'inventory_stock', 'inbound_receipts'] as const;
    let last: unknown;
    for (const m of menus) {
      try {
        await authorize(r, actor, m, 'view');
        return r.sites.listWarehouseOptions();
      } catch (e) {
        if (!isDomainError(e) || e.code !== 'FORBIDDEN') throw e;
        last = e;
      }
    }
    throw last;
  });
}

export async function createWarehouse(uow: UnitOfWork, actor: string, input: WarehouseCreate) {
  return uow.run(async (r) => {
    await requireMultiSite(r);
    await authorize(r, actor, MENU, 'create');
    parseTimezone(input.timezone);
    if (!(await r.sites.findSiteById(input.site_id)))
      throw new DomainError('NOT_FOUND', undefined, 'Site tidak ditemukan');
    if (await r.sites.warehouseCodeExists(input.code))
      throw new DomainError('CONFLICT', 'CODE_TAKEN', `Kode gudang ${input.code} sudah dipakai`);
    const id = await r.sites.insertWarehouse(input);
    const created = (await r.sites.findWarehouseById(id))!;
    await r.audit.log({
      userId: actor,
      entity: 'warehouse',
      entityId: id,
      action: 'CREATE',
      after: created,
    });
    return created;
  });
}

/**
 * PATCH warehouse — boleh edit `master_sites` ATAU `config_settings` (I-53 / FR-MD-11
 * instalasi satu gudang). Tidak di-gate enable_multi_site.
 */
export async function updateWarehouse(
  uow: UnitOfWork,
  actor: string,
  id: string,
  input: WarehouseUpdate,
) {
  return uow.run(async (r) => {
    await authorizeWarehousePatch(r, actor);
    if (input.timezone !== undefined) parseTimezone(input.timezone);
    if (!(await r.sites.lockWarehouse(id)))
      throw new DomainError('NOT_FOUND', undefined, 'Gudang tidak ditemukan');
    const before = (await r.sites.findWarehouseById(id))!;
    await r.sites.updateWarehouse(id, input);
    const after = (await r.sites.findWarehouseById(id))!;
    await r.audit.log({
      userId: actor,
      entity: 'warehouse',
      entityId: id,
      action: 'UPDATE',
      before,
      after,
    });
    return after;
  });
}

export async function deleteWarehouse(uow: UnitOfWork, actor: string, id: string) {
  return uow.run(async (r) => {
    await requireMultiSite(r);
    await authorize(r, actor, MENU, 'delete');
    if (!(await r.sites.lockWarehouse(id)))
      throw new DomainError('NOT_FOUND', undefined, 'Gudang tidak ditemukan');
    const before = (await r.sites.findWarehouseById(id))!;
    if (await r.sites.warehouseInUse(id))
      throw new DomainError('CONFLICT', 'IN_USE', 'Gudang masih dirujuk data lain');
    await r.sites.deleteWarehouse(id);
    await r.audit.log({
      userId: actor,
      entity: 'warehouse',
      entityId: id,
      action: 'DELETE',
      before,
    });
    return { id, deleted: true };
  });
}
