import { asc, count, eq, sql } from 'drizzle-orm';
import { schema } from '@wms/db';
import type {
  SiteCreate,
  SiteDto,
  SiteUpdate,
  WarehouseCreate,
  WarehouseDto,
  WarehouseOptionDto,
  WarehouseUpdate,
} from '@wms/contracts';
import type { SiteRepository } from '@wms/application';
import type { Tx } from './tx';

const { site, warehouse, location } = schema;

function mapWh(r: {
  id: string;
  siteId: string;
  code: string;
  name: string;
  timezone: string;
  createdAt: string;
  locationCount?: number;
}): WarehouseDto {
  return {
    id: r.id,
    site_id: r.siteId,
    code: r.code,
    name: r.name,
    timezone: r.timezone,
    location_count: r.locationCount ?? 0,
    created_at: r.createdAt,
  };
}

export class DrizzleSiteRepository implements SiteRepository {
  constructor(private readonly tx: Tx) {}

  private async warehousesBySiteIds(siteIds: string[]) {
    if (siteIds.length === 0) return new Map<string, WarehouseDto[]>();
    const rows = await this.tx
      .select({
        id: warehouse.id,
        siteId: warehouse.siteId,
        code: warehouse.code,
        name: warehouse.name,
        timezone: warehouse.timezone,
        createdAt: warehouse.createdAt,
        locationCount: sql<number>`(SELECT count(*)::int FROM location WHERE location.warehouse_id = ${warehouse.id})`,
      })
      .from(warehouse)
      .orderBy(asc(warehouse.code));
    const map = new Map<string, WarehouseDto[]>();
    for (const row of rows) {
      if (!siteIds.includes(row.siteId)) continue;
      const list = map.get(row.siteId) ?? [];
      list.push(mapWh({ ...row, locationCount: Number(row.locationCount) }));
      map.set(row.siteId, list);
    }
    return map;
  }

  async listSites(): Promise<SiteDto[]> {
    const rows = await this.tx
      .select({
        id: site.id,
        code: site.code,
        name: site.name,
        address: site.address,
        createdAt: site.createdAt,
      })
      .from(site)
      .orderBy(asc(site.code));
    const wh = await this.warehousesBySiteIds(rows.map((r) => r.id));
    return rows.map((r) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      address: r.address,
      warehouses: wh.get(r.id) ?? [],
      created_at: r.createdAt,
    }));
  }

  async findSiteById(id: string): Promise<SiteDto | null> {
    const [r] = await this.tx
      .select({
        id: site.id,
        code: site.code,
        name: site.name,
        address: site.address,
        createdAt: site.createdAt,
      })
      .from(site)
      .where(eq(site.id, id))
      .limit(1);
    if (!r) return null;
    const wh = await this.warehousesBySiteIds([r.id]);
    return {
      id: r.id,
      code: r.code,
      name: r.name,
      address: r.address,
      warehouses: wh.get(r.id) ?? [],
      created_at: r.createdAt,
    };
  }

  async siteCodeExists(code: string) {
    const [r] = await this.tx
      .select({ id: site.id })
      .from(site)
      .where(eq(site.code, code))
      .limit(1);
    return !!r;
  }

  async insertSite(p: SiteCreate) {
    const [r] = await this.tx
      .insert(site)
      .values({
        code: p.code,
        name: p.name,
        address: p.address ?? null,
      })
      .returning({ id: site.id });
    return r!.id;
  }

  async updateSite(id: string, p: SiteUpdate) {
    await this.tx
      .update(site)
      .set({
        ...(p.name !== undefined ? { name: p.name } : {}),
        ...(p.address !== undefined ? { address: p.address } : {}),
      })
      .where(eq(site.id, id));
  }

  async lockSite(id: string) {
    const [row] = await this.tx
      .select({ id: site.id })
      .from(site)
      .where(eq(site.id, id))
      .for('update')
      .limit(1);
    return !!row;
  }

  async deleteSite(id: string) {
    await this.tx.delete(site).where(eq(site.id, id));
  }

  async countWarehousesBySite(siteId: string) {
    const [r] = await this.tx
      .select({ n: count() })
      .from(warehouse)
      .where(eq(warehouse.siteId, siteId));
    return r?.n ?? 0;
  }

  async listWarehouseOptions(): Promise<WarehouseOptionDto[]> {
    const rows = await this.tx
      .select({
        id: warehouse.id,
        code: warehouse.code,
        name: warehouse.name,
        timezone: warehouse.timezone,
        siteId: site.id,
        siteCode: site.code,
        siteName: site.name,
      })
      .from(warehouse)
      .innerJoin(site, eq(site.id, warehouse.siteId))
      .orderBy(asc(warehouse.code));
    return rows.map((r) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      timezone: r.timezone,
      site: { id: r.siteId, code: r.siteCode, name: r.siteName },
    }));
  }

  async findWarehouseById(id: string): Promise<WarehouseDto | null> {
    const [r] = await this.tx
      .select({
        id: warehouse.id,
        siteId: warehouse.siteId,
        code: warehouse.code,
        name: warehouse.name,
        timezone: warehouse.timezone,
        createdAt: warehouse.createdAt,
      })
      .from(warehouse)
      .where(eq(warehouse.id, id))
      .limit(1);
    return r ? mapWh(r) : null;
  }

  async warehouseCodeExists(code: string) {
    const [r] = await this.tx
      .select({ id: warehouse.id })
      .from(warehouse)
      .where(eq(warehouse.code, code))
      .limit(1);
    return !!r;
  }

  async insertWarehouse(p: WarehouseCreate) {
    const [r] = await this.tx
      .insert(warehouse)
      .values({
        siteId: p.site_id,
        code: p.code,
        name: p.name,
        timezone: p.timezone,
      })
      .returning({ id: warehouse.id });
    return r!.id;
  }

  async updateWarehouse(id: string, p: WarehouseUpdate) {
    await this.tx
      .update(warehouse)
      .set({
        ...(p.name !== undefined ? { name: p.name } : {}),
        ...(p.timezone !== undefined ? { timezone: p.timezone } : {}),
      })
      .where(eq(warehouse.id, id));
  }

  async lockWarehouse(id: string) {
    const [row] = await this.tx
      .select({ id: warehouse.id })
      .from(warehouse)
      .where(eq(warehouse.id, id))
      .for('update')
      .limit(1);
    return !!row;
  }

  async deleteWarehouse(id: string) {
    await this.tx.delete(warehouse).where(eq(warehouse.id, id));
  }

  async warehouseInUse(id: string) {
    const [r] = await this.tx
      .select({ n: count() })
      .from(location)
      .where(eq(location.warehouseId, id));
    return (r?.n ?? 0) > 0;
  }
}
