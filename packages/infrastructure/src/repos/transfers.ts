import { and, asc, count, desc, eq, ilike, sql } from 'drizzle-orm';
import { schema } from '@wms/db';
import type {
  TransferDto,
  TransferLineDto,
  TransferListQuery,
  TransferUpdate,
} from '@wms/contracts';
import type { TransferRepository } from '@wms/application';
import type { Tx } from './tx';
import { nextDocSeq } from './doc-counter';
import { closeHu, huHasStock } from './handling-unit';
import { rows as sqlRows } from './sql';

const { operation, operationLine, operationType, warehouse, handlingUnit, stockMove, quant } =
  schema;

const OP_TRF = 'INT_TRANSFER';
const NIL_UUID = '00000000-0000-0000-0000-000000000000';

async function operationTypeId(tx: Tx) {
  const [r] = await tx
    .select({ id: operationType.id })
    .from(operationType)
    .where(eq(operationType.code, OP_TRF))
    .limit(1);
  return r?.id ?? null;
}

async function loadLines(tx: Tx, operationIds: string[]): Promise<Map<string, TransferLineDto[]>> {
  const map = new Map<string, TransferLineDto[]>();
  if (operationIds.length === 0) return map;

  const lineRows = await sqlRows<{
    line_id: string;
    operation_id: string;
    product_id: string;
    product_code: string;
    product_name: string;
    traceability: TransferLineDto['product']['traceability'];
    qty: string;
    qty_base: string;
    line_status: TransferLineDto['status'];
    uom_id: string;
    uom_code: string;
    uom_name: string;
    hu_id: string | null;
    hu_code: string | null;
    hu_status: NonNullable<TransferLineDto['hu']>['status'] | null;
    from_loc_id: string | null;
    from_loc_code: string | null;
    to_loc_id: string | null;
    to_loc_code: string | null;
  }>(
    tx,
    sql`
      SELECT
        ol.id AS line_id,
        ol.operation_id,
        p.id AS product_id,
        p.code AS product_code,
        p.name AS product_name,
        p.traceability,
        ol.qty::text AS qty,
        ol.qty_base::text AS qty_base,
        ol.status AS line_status,
        u.id AS uom_id,
        u.code AS uom_code,
        u.name AS uom_name,
        hu.id AS hu_id,
        hu.code AS hu_code,
        hu.status AS hu_status,
        fl.id AS from_loc_id,
        fl.code AS from_loc_code,
        tl.id AS to_loc_id,
        tl.code AS to_loc_code
      FROM operation_line ol
      INNER JOIN product p ON p.id = ol.product_id
      INNER JOIN uom u ON u.id = ol.uom_id
      LEFT JOIN handling_unit hu ON hu.id = ol.hu_id
      LEFT JOIN location fl ON fl.id = ol.from_location_id
      LEFT JOIN location tl ON tl.id = ol.to_location_id
      WHERE ol.operation_id IN (${sql.join(
        operationIds.map((id) => sql`${id}::uuid`),
        sql`, `,
      )})
      ORDER BY ol.id
    `,
  );

  for (const r of lineRows) {
    const line: TransferLineDto = {
      id: r.line_id,
      product: {
        id: r.product_id,
        code: r.product_code,
        name: r.product_name,
        traceability: r.traceability,
      },
      qty: r.qty,
      qty_base: r.qty_base,
      uom: { id: r.uom_id, code: r.uom_code, name: r.uom_name },
      hu: r.hu_id ? { id: r.hu_id, code: r.hu_code!, status: r.hu_status! } : null,
      from_location: r.from_loc_id ? { id: r.from_loc_id, code: r.from_loc_code! } : null,
      to_location: r.to_loc_id ? { id: r.to_loc_id, code: r.to_loc_code! } : null,
      status: r.line_status,
    };
    const list = map.get(r.operation_id) ?? [];
    list.push(line);
    map.set(r.operation_id, list);
  }
  return map;
}

function mapHeaders(
  ops: Array<{
    id: string;
    refNo: string;
    status: TransferDto['status'];
    whId: string;
    whCode: string;
    whName: string;
    otId: string;
    otCode: string;
    otName: string;
    confirmedAt: string | null;
    createdAt: string;
  }>,
  linesByOp: Map<string, TransferLineDto[]>,
): TransferDto[] {
  return ops.map((o) => ({
    id: o.id,
    ref_no: o.refNo,
    status: o.status,
    warehouse: { id: o.whId, code: o.whCode, name: o.whName },
    operation_type: { id: o.otId, code: o.otCode, name: o.otName },
    lines: linesByOp.get(o.id) ?? [],
    confirmed_at: o.confirmedAt,
    created_at: o.createdAt,
  }));
}

export class DrizzleTransferRepository implements TransferRepository {
  constructor(private readonly tx: Tx) {}

  private async typeId() {
    const id = await operationTypeId(this.tx);
    if (!id) throw new Error('operation_type INT_TRANSFER tidak ada');
    return id;
  }

  async list(q: TransferListQuery) {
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
        otId: operationType.id,
        otCode: operationType.code,
        otName: operationType.name,
        confirmedAt: operation.confirmedAt,
        createdAt: operation.createdAt,
      })
      .from(operation)
      .innerJoin(warehouse, eq(warehouse.id, operation.warehouseId))
      .innerJoin(operationType, eq(operationType.id, operation.operationTypeId))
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
        otId: operationType.id,
        otCode: operationType.code,
        otName: operationType.name,
        confirmedAt: operation.confirmedAt,
        createdAt: operation.createdAt,
      })
      .from(operation)
      .innerJoin(warehouse, eq(warehouse.id, operation.warehouseId))
      .innerJoin(operationType, eq(operationType.id, operation.operationTypeId))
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

  async findOperationTypeByCode(code: string) {
    const [r] = await this.tx
      .select({
        id: operationType.id,
        code: operationType.code,
        name: operationType.name,
      })
      .from(operationType)
      .where(eq(operationType.code, code))
      .limit(1);
    return r ?? null;
  }

  nextDocSeq(scope: string, year: number) {
    return nextDocSeq(this.tx, scope, year);
  }

  async insertTransfer(p: {
    operationTypeId: string;
    refNo: string;
    warehouseId: string;
    note: string | null;
    createdBy: string;
  }) {
    const [r] = await this.tx
      .insert(operation)
      .values({
        operationTypeId: p.operationTypeId,
        refNo: p.refNo,
        warehouseId: p.warehouseId,
        note: p.note,
        createdBy: p.createdBy,
        status: 'DRAFT',
      })
      .returning({ id: operation.id });
    return r!.id;
  }

  async updateTransferHeader(id: string, p: TransferUpdate) {
    const patch: Record<string, unknown> = {};
    if (p.note !== undefined) patch.note = p.note;
    if (Object.keys(patch).length)
      await this.tx.update(operation).set(patch).where(eq(operation.id, id));
  }

  async cancelTransfer(id: string, actor: string) {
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

  async setLineToLocation(lineId: string, locationId: string) {
    await this.tx
      .update(operationLine)
      .set({ toLocationId: locationId })
      .where(eq(operationLine.id, lineId));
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

  async addQuantAvailable(p: {
    productId: string;
    locationId: string;
    huId: string | null;
    qty: string;
  }) {
    const huSql = p.huId ? sql`${p.huId}::uuid` : sql`NULL`;
    await this.tx.execute(sql`
      INSERT INTO quant (product_id, location_id, batch_id, hu_id, qty, status)
      VALUES (
        ${p.productId}::uuid,
        ${p.locationId}::uuid,
        NULL,
        ${huSql},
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

  huHasStock(huId: string) {
    return huHasStock(this.tx, huId);
  }

  closeHu(huId: string, status: 'SHIPPED' | 'EMPTY') {
    return closeHu(this.tx, huId, status);
  }

  async moveHu(huId: string, locationId: string) {
    await this.tx
      .update(handlingUnit)
      .set({ locationId, status: 'INTACT' })
      .where(eq(handlingUnit.id, huId));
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
