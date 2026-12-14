import { and, asc, count, eq, ilike, isNull, sql } from 'drizzle-orm';
import { schema } from '@wms/db';
import type {
  LocationCreate,
  LocationDto,
  LocationListQuery,
  LocationType,
  LocationUpdate,
} from '@wms/contracts';
import type { LocationRepository } from '@wms/application';
import type { Tx } from './tx';

const { location, warehouse } = schema;

function mapRow(r: {
  id: string;
  warehouseId: string | null;
  warehouseCode: string | null;
  warehouseName: string | null;
  code: string;
  parentId: string | null;
  type: LocationType;
  isSystem: boolean;
  isUsable: boolean;
  createdAt: string;
  childCount: number;
}): LocationDto {
  return {
    id: r.id,
    warehouse:
      r.warehouseId && r.warehouseCode && r.warehouseName
        ? { id: r.warehouseId, code: r.warehouseCode, name: r.warehouseName }
        : null,
    code: r.code,
    parent_id: r.parentId,
    type: r.type,
    is_system: r.isSystem,
    is_usable: r.isUsable,
    used: Number(r.childCount) > 0,
    created_at: r.createdAt,
  };
}

export class DrizzleLocationRepository implements LocationRepository {
  constructor(private readonly tx: Tx) {}

  private baseSelect() {
    return this.tx
      .select({
        id: location.id,
        warehouseId: location.warehouseId,
        warehouseCode: warehouse.code,
        warehouseName: warehouse.name,
        code: location.code,
        parentId: location.parentId,
        type: location.type,
        isSystem: location.isSystem,
        isUsable: location.isUsable,
        createdAt: location.createdAt,
        childCount: sql<number>`(SELECT count(*)::int FROM location c WHERE c.parent_id = ${location.id})`,
      })
      .from(location)
      .leftJoin(warehouse, eq(warehouse.id, location.warehouseId));
  }

  async list(q: LocationListQuery) {
    const conds = [];
    if (q.warehouse_id) conds.push(eq(location.warehouseId, q.warehouse_id));
    if (q.type) conds.push(eq(location.type, q.type));
    if (q.is_usable === true) conds.push(eq(location.isUsable, true));
    if (q.is_usable === false) conds.push(eq(location.isUsable, false));
    if (!q.include_system) conds.push(eq(location.isSystem, false));
    if (q.q) conds.push(ilike(location.code, `%${q.q}%`));
    const where = conds.length ? and(...conds) : undefined;
    const page = q.page ?? 1;
    const per = q.per_page ?? 50;
    const rows = await this.baseSelect()
      .where(where)
      .orderBy(asc(location.isSystem), asc(warehouse.code), asc(location.code))
      .limit(per)
      .offset((page - 1) * per);
    const [tot] = await this.tx
      .select({ n: count() })
      .from(location)
      .leftJoin(warehouse, eq(warehouse.id, location.warehouseId))
      .where(where);
    return { rows: rows.map(mapRow), total: tot?.n ?? 0 };
  }

  async findById(id: string) {
    const [r] = await this.baseSelect().where(eq(location.id, id)).limit(1);
    return r ? mapRow(r) : null;
  }

  async codeExists(warehouseId: string | null, code: string) {
    const [r] = await this.tx
      .select({ id: location.id })
      .from(location)
      .where(
        warehouseId
          ? and(eq(location.warehouseId, warehouseId), eq(location.code, code))
          : and(isNull(location.warehouseId), eq(location.code, code)),
      )
      .limit(1);
    return !!r;
  }

  async insert(p: LocationCreate) {
    const [r] = await this.tx
      .insert(location)
      .values({
        warehouseId: p.warehouse_id,
        code: p.code,
        type: p.type,
        parentId: p.parent_id ?? null,
        isUsable: p.is_usable ?? true,
        isSystem: false,
      })
      .returning({ id: location.id });
    return r!.id;
  }

  async update(id: string, p: LocationUpdate) {
    await this.tx
      .update(location)
      .set({
        ...(p.parent_id !== undefined ? { parentId: p.parent_id } : {}),
        ...(p.is_usable !== undefined ? { isUsable: p.is_usable } : {}),
        ...(p.type !== undefined ? { type: p.type } : {}),
      })
      .where(eq(location.id, id));
  }

  async lock(id: string) {
    const [row] = await this.tx
      .select({ id: location.id })
      .from(location)
      .where(eq(location.id, id))
      .for('update')
      .limit(1);
    return !!row;
  }

  async delete(id: string) {
    await this.tx.delete(location).where(eq(location.id, id));
  }

  async countChildren(id: string) {
    const [r] = await this.tx
      .select({ n: count() })
      .from(location)
      .where(eq(location.parentId, id));
    return r?.n ?? 0;
  }

  async inUse(id: string) {
    return (await this.countChildren(id)) > 0;
  }
}
