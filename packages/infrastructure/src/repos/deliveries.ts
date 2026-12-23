import { and, asc, count, desc, eq, ilike, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import { schema } from '@wms/db';
import type {
  DeliveryDto,
  DeliveryLineDto,
  DeliveryListQuery,
  DeliveryQueueDto,
  DeliveryQueueQuery,
  DeliveryUpdate,
} from '@wms/contracts';
import type { DeliveryRepository } from '@wms/application';
import type { Tx } from './tx';
import { nextDocSeq } from './doc-counter';
import { closeHu, huHasStock } from './handling-unit';
import { rows as sqlRows } from './sql';

const {
  operation,
  operationLine,
  operationType,
  warehouse,
  partner,
  product,
  uom,
  handlingUnit,
  location,
  stockMove,
  quant,
} = schema;

const OP_OUT = 'OUT_DELIVERY';

async function operationTypeId(tx: Tx) {
  const [r] = await tx
    .select({ id: operationType.id })
    .from(operationType)
    .where(eq(operationType.code, OP_OUT))
    .limit(1);
  return r?.id ?? null;
}

async function loadLines(tx: Tx, operationIds: string[]): Promise<Map<string, DeliveryLineDto[]>> {
  const map = new Map<string, DeliveryLineDto[]>();
  if (operationIds.length === 0) return map;
  const fromLoc = location;
  const rows = await tx
    .select({
      lineId: operationLine.id,
      operationId: operationLine.operationId,
      productId: product.id,
      productCode: product.code,
      productName: product.name,
      traceability: product.traceability,
      qty: operationLine.qty,
      qtyBase: operationLine.qtyBase,
      lineStatus: operationLine.status,
      uomId: uom.id,
      uomCode: uom.code,
      uomName: uom.name,
      huId: handlingUnit.id,
      huCode: handlingUnit.code,
      huStatus: handlingUnit.status,
      fromLocId: fromLoc.id,
      fromLocCode: fromLoc.code,
    })
    .from(operationLine)
    .innerJoin(product, eq(product.id, operationLine.productId))
    .innerJoin(uom, eq(uom.id, operationLine.uomId))
    .leftJoin(handlingUnit, eq(handlingUnit.id, operationLine.huId))
    .leftJoin(fromLoc, eq(fromLoc.id, operationLine.fromLocationId))
    .where(inArray(operationLine.operationId, operationIds))
    .orderBy(asc(operationLine.id));

  for (const r of rows) {
    const line: DeliveryLineDto = {
      id: r.lineId,
      product: {
        id: r.productId,
        code: r.productCode,
        name: r.productName,
        traceability: r.traceability,
      },
      qty: String(r.qty),
      qty_base: String(r.qtyBase),
      uom: { id: r.uomId, code: r.uomCode, name: r.uomName },
      hu: r.huId ? { id: r.huId, code: r.huCode!, status: r.huStatus! } : null,
      from_location: r.fromLocId ? { id: r.fromLocId, code: r.fromLocCode! } : null,
      status: r.lineStatus,
    };
    const list = map.get(r.operationId) ?? [];
    list.push(line);
    map.set(r.operationId, list);
  }
  return map;
}

function mapHeaders(
  ops: Array<{
    id: string;
    refNo: string;
    status: DeliveryDto['status'];
    whId: string;
    whCode: string;
    whName: string;
    partnerId: string | null;
    partnerCode: string | null;
    partnerName: string | null;
    otId: string;
    otCode: string;
    otName: string;
    submittedAt: string | null;
    confirmedAt: string | null;
    createdAt: string;
  }>,
  linesByOp: Map<string, DeliveryLineDto[]>,
): DeliveryDto[] {
  return ops.map((o) => ({
    id: o.id,
    ref_no: o.refNo,
    status: o.status,
    warehouse: { id: o.whId, code: o.whCode, name: o.whName },
    partner:
      o.partnerId && o.partnerCode && o.partnerName
        ? { id: o.partnerId, code: o.partnerCode, name: o.partnerName }
        : null,
    operation_type: { id: o.otId, code: o.otCode, name: o.otName },
    lines: linesByOp.get(o.id) ?? [],
    submitted_at: o.submittedAt,
    confirmed_at: o.confirmedAt,
    created_at: o.createdAt,
  }));
}

export class DrizzleDeliveryRepository implements DeliveryRepository {
  constructor(private readonly tx: Tx) {}

  private async typeId() {
    const id = await operationTypeId(this.tx);
    if (!id) throw new Error('operation_type OUT_DELIVERY tidak ada');
    return id;
  }

  async list(q: DeliveryListQuery) {
    const typeId = await this.typeId();
    const conds = [eq(operation.operationTypeId, typeId)];
    if (q.status) conds.push(eq(operation.status, q.status));
    if (q.warehouse_id) conds.push(eq(operation.warehouseId, q.warehouse_id));
    if (q.q) conds.push(ilike(operation.refNo, `%${q.q}%`));
    const where = and(...conds);
    const page = q.page ?? 1;
    const per = q.per_page ?? 50;
    const rows = await this.tx
      .select({
        id: operation.id,
        refNo: operation.refNo,
        status: operation.status,
        whId: warehouse.id,
        whCode: warehouse.code,
        whName: warehouse.name,
        partnerId: partner.id,
        partnerCode: partner.code,
        partnerName: partner.name,
        otId: operationType.id,
        otCode: operationType.code,
        otName: operationType.name,
        submittedAt: operation.submittedAt,
        confirmedAt: operation.confirmedAt,
        createdAt: operation.createdAt,
      })
      .from(operation)
      .innerJoin(warehouse, eq(warehouse.id, operation.warehouseId))
      .innerJoin(operationType, eq(operationType.id, operation.operationTypeId))
      .leftJoin(partner, eq(partner.id, operation.partnerId))
      .where(where)
      .orderBy(desc(operation.createdAt), asc(operation.id))
      .limit(per)
      .offset((page - 1) * per);
    const linesByOp = await loadLines(
      this.tx,
      rows.map((r) => r.id),
    );
    const [tot] = await this.tx.select({ n: count() }).from(operation).where(where);
    return { rows: mapHeaders(rows, linesByOp), total: tot?.n ?? 0 };
  }

  async listQueue(q: DeliveryQueueQuery) {
    const typeId = await this.typeId();
    const conds = [
      eq(operation.operationTypeId, typeId),
      eq(operation.status, 'READY'),
      isNotNull(operation.submittedAt),
    ];
    if (q.warehouse_id) conds.push(eq(operation.warehouseId, q.warehouse_id));
    if (q.q) conds.push(ilike(operation.refNo, `%${q.q}%`));
    const where = and(...conds);
    const page = q.page ?? 1;
    const per = q.per_page ?? 50;
    const rows = await this.tx
      .select({
        id: operation.id,
        refNo: operation.refNo,
        status: operation.status,
        whId: warehouse.id,
        whCode: warehouse.code,
        whName: warehouse.name,
        submittedAt: operation.submittedAt,
      })
      .from(operation)
      .innerJoin(warehouse, eq(warehouse.id, operation.warehouseId))
      .where(where)
      .orderBy(asc(operation.submittedAt), asc(operation.id))
      .limit(per)
      .offset((page - 1) * per);
    const linesByOp = await loadLines(
      this.tx,
      rows.map((r) => r.id),
    );
    const [tot] = await this.tx.select({ n: count() }).from(operation).where(where);
    const dtos: DeliveryQueueDto[] = rows.map((o) => ({
      id: o.id,
      ref_no: o.refNo,
      status: o.status,
      warehouse: { id: o.whId, code: o.whCode, name: o.whName },
      submitted_at: o.submittedAt,
      lines: linesByOp.get(o.id) ?? [],
    }));
    return { rows: dtos, total: tot?.n ?? 0 };
  }

  async findById(id: string) {
    const typeId = await this.typeId();
    const [row] = await this.tx
      .select({
        id: operation.id,
        refNo: operation.refNo,
        status: operation.status,
        whId: warehouse.id,
        whCode: warehouse.code,
        whName: warehouse.name,
        partnerId: partner.id,
        partnerCode: partner.code,
        partnerName: partner.name,
        otId: operationType.id,
        otCode: operationType.code,
        otName: operationType.name,
        submittedAt: operation.submittedAt,
        confirmedAt: operation.confirmedAt,
        createdAt: operation.createdAt,
      })
      .from(operation)
      .innerJoin(warehouse, eq(warehouse.id, operation.warehouseId))
      .innerJoin(operationType, eq(operationType.id, operation.operationTypeId))
      .leftJoin(partner, eq(partner.id, operation.partnerId))
      .where(and(eq(operation.id, id), eq(operation.operationTypeId, typeId)))
      .limit(1);
    if (!row) return null;
    const linesByOp = await loadLines(this.tx, [id]);
    return mapHeaders([row], linesByOp)[0] ?? null;
  }

  async lock(id: string) {
    const typeId = await this.typeId();
    const locked = await sqlRows<{ id: string }>(
      this.tx,
      sql`
      SELECT id FROM operation
      WHERE id = ${id} AND operation_type_id = ${typeId}
      FOR UPDATE
    `,
    );
    return locked.length > 0;
  }

  async findPartnerById(id: string) {
    const [r] = await this.tx
      .select({ id: partner.id, code: partner.code, name: partner.name })
      .from(partner)
      .where(eq(partner.id, id))
      .limit(1);
    return r ?? null;
  }

  async findOperationTypeByCode(code: string) {
    const [r] = await this.tx
      .select({
        id: operationType.id,
        code: operationType.code,
        name: operationType.name,
        default_dest_location_id: operationType.defaultDestLocationId,
      })
      .from(operationType)
      .where(eq(operationType.code, code))
      .limit(1);
    return r ?? null;
  }

  async findSystemLocationId(code: string) {
    const [r] = await this.tx
      .select({ id: location.id })
      .from(location)
      .where(and(eq(location.code, code), isNull(location.warehouseId)))
      .limit(1);
    return r?.id ?? null;
  }

  nextDocSeq(scope: string, year: number) {
    return nextDocSeq(this.tx, scope, year);
  }

  async insertDelivery(p: {
    operationTypeId: string;
    refNo: string;
    warehouseId: string;
    partnerId: string | null;
    note: string | null;
    createdBy: string;
  }) {
    const [r] = await this.tx
      .insert(operation)
      .values({
        operationTypeId: p.operationTypeId,
        refNo: p.refNo,
        warehouseId: p.warehouseId,
        partnerId: p.partnerId,
        note: p.note,
        createdBy: p.createdBy,
        status: 'DRAFT',
      })
      .returning({ id: operation.id });
    return r!.id;
  }

  async updateDeliveryHeader(id: string, p: DeliveryUpdate) {
    const patch: Record<string, unknown> = {};
    if (p.partner_id !== undefined) patch.partnerId = p.partner_id;
    if (p.note !== undefined) patch.note = p.note;
    if (Object.keys(patch).length)
      await this.tx.update(operation).set(patch).where(eq(operation.id, id));
  }

  async cancelDelivery(id: string, actor: string) {
    await this.tx
      .update(operation)
      .set({
        status: 'CANCELLED',
        cancelledAt: sql`now()`,
        cancelledBy: actor,
      })
      .where(eq(operation.id, id));
    await this.tx
      .update(operationLine)
      .set({ status: 'CANCELLED' })
      .where(eq(operationLine.operationId, id));
  }

  async insertLine(p: {
    operationId: string;
    productId: string;
    qty: string;
    qtyBase: string;
    uomId: string;
  }) {
    const [r] = await this.tx
      .insert(operationLine)
      .values({
        operationId: p.operationId,
        productId: p.productId,
        qty: p.qty,
        qtyBase: p.qtyBase,
        uomId: p.uomId,
        status: 'PENDING',
      })
      .returning({ id: operationLine.id });
    return r!.id;
  }

  async setLineQty(lineId: string, p: { qty: string; qtyBase: string }) {
    await this.tx
      .update(operationLine)
      .set({ qty: p.qty, qtyBase: p.qtyBase })
      .where(eq(operationLine.id, lineId));
  }

  async deleteLine(lineId: string, operationId: string) {
    await this.tx
      .delete(operationLine)
      .where(and(eq(operationLine.id, lineId), eq(operationLine.operationId, operationId)));
  }

  async setLineFromLocation(lineId: string, locationId: string) {
    await this.tx
      .update(operationLine)
      .set({ fromLocationId: locationId })
      .where(eq(operationLine.id, lineId));
  }

  async markReady(id: string, at: Date) {
    const iso = at.toISOString();
    await this.tx
      .update(operation)
      .set({
        status: 'READY',
        submittedAt: iso,
        startedAt: iso,
      })
      .where(eq(operation.id, id));
  }

  async markConfirmed(id: string, at: Date) {
    await this.tx
      .update(operation)
      .set({ status: 'DONE', confirmedAt: at.toISOString() })
      .where(eq(operation.id, id));
  }

  async setLineDone(lineId: string, qtyDoneBase: string) {
    await this.tx
      .update(operationLine)
      .set({ status: 'DONE', qtyDoneBase })
      .where(eq(operationLine.id, lineId));
  }

  async availableQtyAt(productId: string, locationId: string) {
    const [r] = await this.tx
      .select({ qty: sql<string>`coalesce(sum(${quant.qty}), 0)` })
      .from(quant)
      .where(
        and(
          eq(quant.productId, productId),
          eq(quant.locationId, locationId),
          eq(quant.status, 'AVAILABLE'),
        ),
      );
    return Number(r?.qty ?? 0);
  }

  async consumeAvailable(p: { productId: string; locationId: string; qty: string }) {
    const need = Number(p.qty);
    const locked = await sqlRows<{ id: string; qty: string; hu_id: string | null }>(
      this.tx,
      sql`
        SELECT id, qty::text, hu_id
        FROM quant
        WHERE product_id = ${p.productId}::uuid
          AND location_id = ${p.locationId}::uuid
          AND status = 'AVAILABLE'
        ORDER BY id
        FOR UPDATE
      `,
    );
    const total = locked.reduce((s, q) => s + Number(q.qty), 0);
    if (total + 1e-9 < need) return null;

    let remaining = need;
    const parts: Array<{ huId: string | null; qty: string }> = [];
    for (const q of locked) {
      if (remaining <= 1e-9) break;
      const qQty = Number(q.qty);
      const take = Math.min(qQty, remaining);
      const left = qQty - take;
      if (left <= 1e-9) {
        await this.tx.delete(quant).where(eq(quant.id, q.id));
      } else {
        await this.tx
          .update(quant)
          .set({ qty: String(left) })
          .where(eq(quant.id, q.id));
      }
      parts.push({ huId: q.hu_id, qty: String(take) });
      remaining -= take;
    }
    return parts;
  }

  huHasStock(huId: string) {
    return huHasStock(this.tx, huId);
  }

  closeHu(huId: string, status: 'SHIPPED' | 'EMPTY') {
    return closeHu(this.tx, huId, status);
  }

  async insertStockMove(p: {
    operationId: string;
    productId: string;
    huId: string | null;
    fromLocationId: string;
    toLocationId: string;
    fromStatus: 'AVAILABLE';
    toStatus: 'AVAILABLE';
    qty: string;
    uomId: string;
    userId: string;
    movedAt: Date;
  }) {
    await this.tx.insert(stockMove).values({
      operationId: p.operationId,
      productId: p.productId,
      huId: p.huId,
      fromLocationId: p.fromLocationId,
      toLocationId: p.toLocationId,
      fromStatus: p.fromStatus,
      toStatus: p.toStatus,
      qty: p.qty,
      uomId: p.uomId,
      userId: p.userId,
      movedAt: p.movedAt.toISOString(),
    });
  }
}
