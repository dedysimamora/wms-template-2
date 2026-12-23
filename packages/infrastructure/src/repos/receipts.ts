import { and, asc, count, desc, eq, ilike, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import { schema } from '@wms/db';
import type {
  PutawayListQuery,
  PutawayReceiptDto,
  ReceiptDto,
  ReceiptLineDto,
  ReceiptListQuery,
  ReceiptUpdate,
} from '@wms/contracts';
import type { ReceiptRepository } from '@wms/application';
import type { Tx } from './tx';
import { nextDocSeq } from './doc-counter';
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
} = schema;

const OP_RCV = 'RCV_SUPPLIER';
const NIL_UUID = '00000000-0000-0000-0000-000000000000';

async function operationTypeId(tx: Tx) {
  const [r] = await tx
    .select({ id: operationType.id })
    .from(operationType)
    .where(eq(operationType.code, OP_RCV))
    .limit(1);
  return r?.id ?? null;
}

async function loadLines(tx: Tx, operationIds: string[]): Promise<Map<string, ReceiptLineDto[]>> {
  const map = new Map<string, ReceiptLineDto[]>();
  if (operationIds.length === 0) return map;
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
      toLocId: location.id,
      toLocCode: location.code,
    })
    .from(operationLine)
    .innerJoin(product, eq(product.id, operationLine.productId))
    .innerJoin(uom, eq(uom.id, operationLine.uomId))
    .leftJoin(handlingUnit, eq(handlingUnit.id, operationLine.huId))
    .leftJoin(location, eq(location.id, operationLine.toLocationId))
    .where(inArray(operationLine.operationId, operationIds))
    .orderBy(asc(operationLine.id));

  for (const r of rows) {
    const line: ReceiptLineDto = {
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
      to_location: r.toLocId ? { id: r.toLocId, code: r.toLocCode! } : null,
      status: r.lineStatus,
    };
    const list = map.get(r.operationId) ?? [];
    list.push(line);
    map.set(r.operationId, list);
  }
  return map;
}

async function mapReceiptHeaders(
  tx: Tx,
  ops: Array<{
    id: string;
    refNo: string;
    status: ReceiptDto['status'];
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
  linesByOp: Map<string, ReceiptLineDto[]>,
): Promise<ReceiptDto[]> {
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

export class DrizzleReceiptRepository implements ReceiptRepository {
  constructor(private readonly tx: Tx) {}

  private async typeId() {
    const id = await operationTypeId(this.tx);
    if (!id) throw new Error('operation_type RCV_SUPPLIER tidak ada');
    return id;
  }

  async list(q: ReceiptListQuery) {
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
    return {
      rows: await mapReceiptHeaders(this.tx, rows, linesByOp),
      total: tot?.n ?? 0,
    };
  }

  async listPutaway(q: PutawayListQuery) {
    const typeId = await this.typeId();
    const conds = [
      eq(operation.operationTypeId, typeId),
      eq(operation.status, 'IN_PROGRESS'),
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
    const dtos: PutawayReceiptDto[] = rows.map((o) => ({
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
    const [dto] = await mapReceiptHeaders(this.tx, [row], linesByOp);
    return dto ?? null;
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
        default_src_location_id: operationType.defaultSrcLocationId,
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

  async insertReceipt(p: {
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

  async updateReceiptHeader(id: string, p: ReceiptUpdate) {
    const patch: Record<string, unknown> = {};
    if (p.partner_id !== undefined) patch.partnerId = p.partner_id;
    if (p.note !== undefined) patch.note = p.note;
    if (Object.keys(patch).length)
      await this.tx.update(operation).set(patch).where(eq(operation.id, id));
  }

  async cancelReceipt(id: string, actor: string) {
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

  async markSubmitted(id: string, at: Date) {
    const iso = at.toISOString();
    await this.tx
      .update(operation)
      .set({
        status: 'IN_PROGRESS',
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

  async insertHu(p: { code: string; huType: 'PALLET'; productId: string; status: 'PENDING' }) {
    const [r] = await this.tx
      .insert(handlingUnit)
      .values({
        code: p.code,
        huType: p.huType,
        productId: p.productId,
        status: p.status,
      })
      .returning({ id: handlingUnit.id });
    return r!.id;
  }

  async setLineHu(lineId: string, huId: string, fromLocationId: string) {
    await this.tx
      .update(operationLine)
      .set({ huId, fromLocationId })
      .where(eq(operationLine.id, lineId));
  }

  async updateLinePutaway(lineId: string, locationId: string) {
    await this.tx
      .update(operationLine)
      .set({ toLocationId: locationId })
      .where(eq(operationLine.id, lineId));
  }

  async setLineDone(lineId: string, qtyDoneBase: string) {
    await this.tx
      .update(operationLine)
      .set({ status: 'DONE', qtyDoneBase })
      .where(eq(operationLine.id, lineId));
  }

  async updateHuOnConfirm(huId: string, locationId: string, productId: string) {
    await this.tx
      .update(handlingUnit)
      .set({ status: 'INTACT', locationId, productId })
      .where(eq(handlingUnit.id, huId));
  }

  async addQuantAvailable(p: { productId: string; locationId: string; huId: string; qty: string }) {
    await this.tx.execute(sql`
      INSERT INTO quant (product_id, location_id, batch_id, hu_id, qty, status)
      VALUES (
        ${p.productId}::uuid,
        ${p.locationId}::uuid,
        NULL,
        ${p.huId}::uuid,
        ${p.qty}::numeric,
        'AVAILABLE'
      )
      ON CONFLICT (
        product_id,
        location_id,
        status,
        (COALESCE(batch_id, ${NIL_UUID}::uuid)),
        (COALESCE(hu_id, ${NIL_UUID}::uuid))
      )
      DO UPDATE SET qty = quant.qty + EXCLUDED.qty
    `);
  }

  async insertStockMove(p: {
    operationId: string;
    productId: string;
    huId: string;
    fromLocationId: string;
    toLocationId: string;
    fromStatus: null;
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
