import { and, asc, count, eq, ilike, or } from 'drizzle-orm';
import { schema } from '@wms/db';
import type { StockListQuery, StockQuantDto } from '@wms/contracts';
import type { StockRepository } from '@wms/application';
import type { Tx } from './tx';

const { quant, product, location, warehouse, batch, handlingUnit, uom } = schema;

export class DrizzleStockRepository implements StockRepository {
  constructor(private readonly tx: Tx) {}

  async list(q: StockListQuery) {
    const conds = [];
    if (q.warehouse_id) conds.push(eq(location.warehouseId, q.warehouse_id));
    if (q.location_id) conds.push(eq(quant.locationId, q.location_id));
    if (q.product_id) conds.push(eq(quant.productId, q.product_id));
    if (q.status) conds.push(eq(quant.status, q.status));
    if (q.q) {
      const like = `%${q.q}%`;
      conds.push(
        or(
          ilike(product.code, like),
          ilike(product.name, like),
          ilike(product.barcode, like),
          ilike(location.code, like),
          ilike(handlingUnit.code, like),
        )!,
      );
    }
    const where = conds.length ? and(...conds) : undefined;
    const page = q.page ?? 1;
    const per = q.per_page ?? 50;

    const rows = await this.tx
      .select({
        id: quant.id,
        qty: quant.qty,
        status: quant.status,
        productId: product.id,
        productCode: product.code,
        productName: product.name,
        productBarcode: product.barcode,
        locationId: location.id,
        locationCode: location.code,
        locationType: location.type,
        warehouseId: warehouse.id,
        warehouseCode: warehouse.code,
        warehouseName: warehouse.name,
        batchId: batch.id,
        batchNo: batch.batchNo,
        huId: handlingUnit.id,
        huCode: handlingUnit.code,
        huType: handlingUnit.huType,
        huStatus: handlingUnit.status,
        uomId: uom.id,
        uomCode: uom.code,
        uomName: uom.name,
      })
      .from(quant)
      .innerJoin(product, eq(product.id, quant.productId))
      .innerJoin(uom, eq(uom.id, product.uomId))
      .innerJoin(location, eq(location.id, quant.locationId))
      .leftJoin(warehouse, eq(warehouse.id, location.warehouseId))
      .leftJoin(batch, eq(batch.id, quant.batchId))
      .leftJoin(handlingUnit, eq(handlingUnit.id, quant.huId))
      .where(where)
      .orderBy(asc(product.code), asc(location.code), asc(handlingUnit.code), asc(quant.id))
      .limit(per)
      .offset((page - 1) * per);

    const [tot] = await this.tx
      .select({ n: count() })
      .from(quant)
      .innerJoin(product, eq(product.id, quant.productId))
      .innerJoin(location, eq(location.id, quant.locationId))
      .leftJoin(handlingUnit, eq(handlingUnit.id, quant.huId))
      .where(where);

    const mapped: StockQuantDto[] = rows.map((r) => ({
      id: r.id,
      product: {
        id: r.productId,
        code: r.productCode,
        name: r.productName,
        barcode: r.productBarcode,
      },
      location: {
        id: r.locationId,
        code: r.locationCode,
        type: r.locationType,
        warehouse:
          r.warehouseId && r.warehouseCode && r.warehouseName
            ? { id: r.warehouseId, code: r.warehouseCode, name: r.warehouseName }
            : null,
      },
      batch: r.batchId && r.batchNo ? { id: r.batchId, batch_no: r.batchNo } : null,
      hu:
        r.huId && r.huCode && r.huType && r.huStatus
          ? { id: r.huId, code: r.huCode, hu_type: r.huType, status: r.huStatus }
          : null,
      status: r.status,
      qty_base: r.qty,
      uom: { id: r.uomId, code: r.uomCode, name: r.uomName },
    }));

    return { rows: mapped, total: tot?.n ?? 0 };
  }
}
