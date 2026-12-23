/**
 * Outbound delivery manual — slice DRAFT → allocate bin → ready → confirm.
 * Operasi tipe OUT_DELIVERY (seed); tanpa SO/ERP, FEFO/reservasi, staging/dock, atau trace BATCH/SERIAL.
 */
import { DomainError, convertUomQty, formatUomQty } from '@wms/domain';
import type {
  DeliveryAllocate,
  DeliveryCreate,
  DeliveryLineCreate,
  DeliveryListQuery,
  DeliveryQueueQuery,
  DeliveryUpdate,
} from '@wms/contracts';
import type { UnitOfWork } from '../ports';
import { authorize } from './authorize';
import { huAtDest, planHus } from './hu-identity';
import { ledgerUomId } from './ledger-uom';
import { findMergeLine } from './merge-line';

const MENU_PICKING = 'outbound_picking';
const MENU_DELIVERIES = 'outbound_deliveries';
const OP_TYPE_CODE = 'OUT_DELIVERY';
const VIRT_CUSTOMER_CODE = 'VIRT-CUSTOMER';
const DOC_SCOPE_DLV = 'REF_DLV';

function utcYear(d: Date): number {
  return d.getUTCFullYear();
}

function assertDraft(status: string) {
  if (status !== 'DRAFT')
    throw new DomainError(
      'BUSINESS_RULE',
      'INVALID_TRANSITION',
      'Hanya delivery DRAFT yang bisa diubah',
    );
}

function assertNotTrace(productTrace: string) {
  if (productTrace !== 'NONE')
    throw new DomainError(
      'BUSINESS_RULE',
      'NOT_SUPPORTED',
      'Traceability produk belum didukung di slice ini',
    );
}

async function loadDelivery(r: Parameters<Parameters<UnitOfWork['run']>[0]>[0], id: string) {
  const row = await r.deliveries.findById(id);
  if (!row) throw new DomainError('NOT_FOUND', undefined, 'Delivery tidak ditemukan');
  return row;
}

async function qtyBaseForLine(
  r: Parameters<Parameters<UnitOfWork['run']>[0]>[0],
  productId: string,
  uomId: string,
  qty: number,
) {
  const product = await r.products.findById(productId);
  if (!product) throw new DomainError('NOT_FOUND', undefined, 'Produk tidak ditemukan');
  const productUom = await r.uom.findById(product.uom.id);
  const lineUom = await r.uom.findById(uomId);
  if (!productUom || !lineUom || !lineUom.is_active)
    throw new DomainError('NOT_FOUND', 'UOM_NOT_FOUND', 'Satuan tidak ditemukan');
  if (lineUom.category.id !== productUom.category.id)
    throw new DomainError(
      'BUSINESS_RULE',
      'CATEGORY_MISMATCH',
      'Satuan harus satu kategori dengan UOM produk',
    );
  const base = convertUomQty(qty, Number(lineUom.ratio_to_ref), Number(productUom.ratio_to_ref));
  return { product, qtyBase: base, lineUom };
}

export async function listDeliveries(uow: UnitOfWork, actor: string, q: DeliveryListQuery) {
  return uow.run(async (r) => {
    await authorize(r, actor, MENU_PICKING, 'view');
    return r.deliveries.list(q);
  });
}

export async function getDelivery(uow: UnitOfWork, actor: string, id: string) {
  return uow.run(async (r) => {
    await authorize(r, actor, MENU_PICKING, 'view');
    return loadDelivery(r, id);
  });
}

export async function createDelivery(uow: UnitOfWork, actor: string, input: DeliveryCreate) {
  return uow.run(async (r) => {
    await authorize(r, actor, MENU_PICKING, 'create');
    if (!(await r.sites.findWarehouseById(input.warehouse_id)))
      throw new DomainError('NOT_FOUND', undefined, 'Gudang tidak ditemukan');
    if (input.partner_id && !(await r.deliveries.findPartnerById(input.partner_id)))
      throw new DomainError('NOT_FOUND', undefined, 'Partner tidak ditemukan');
    const opType = await r.deliveries.findOperationTypeByCode(OP_TYPE_CODE);
    if (!opType)
      throw new DomainError('NOT_FOUND', undefined, 'Tipe operasi delivery tidak dikonfigurasi');
    const now = new Date();
    const seq = await r.deliveries.nextDocSeq(DOC_SCOPE_DLV, utcYear(now));
    const refNo = `DLV-${utcYear(now)}-${String(seq).padStart(6, '0')}`;
    const id = await r.deliveries.insertDelivery({
      operationTypeId: opType.id,
      refNo,
      warehouseId: input.warehouse_id,
      partnerId: input.partner_id ?? null,
      note: input.note ?? null,
      createdBy: actor,
    });
    const created = (await r.deliveries.findById(id))!;
    await r.audit.log({
      userId: actor,
      entity: 'operation',
      entityId: id,
      action: 'CREATE',
      after: created,
    });
    return created;
  });
}

export async function updateDelivery(
  uow: UnitOfWork,
  actor: string,
  id: string,
  input: DeliveryUpdate,
) {
  return uow.run(async (r) => {
    await authorize(r, actor, MENU_PICKING, 'edit');
    if (!(await r.deliveries.lock(id)))
      throw new DomainError('NOT_FOUND', undefined, 'Delivery tidak ditemukan');
    const before = await loadDelivery(r, id);
    assertDraft(before.status);
    if (input.partner_id && !(await r.deliveries.findPartnerById(input.partner_id)))
      throw new DomainError('NOT_FOUND', undefined, 'Partner tidak ditemukan');
    await r.deliveries.updateDeliveryHeader(id, input);
    const after = (await r.deliveries.findById(id))!;
    await r.audit.log({
      userId: actor,
      entity: 'operation',
      entityId: id,
      action: 'UPDATE',
      before,
      after,
    });
    return after;
  });
}

export async function cancelDelivery(uow: UnitOfWork, actor: string, id: string) {
  return uow.run(async (r) => {
    await authorize(r, actor, MENU_PICKING, 'edit');
    if (!(await r.deliveries.lock(id)))
      throw new DomainError('NOT_FOUND', undefined, 'Delivery tidak ditemukan');
    const before = await loadDelivery(r, id);
    if (before.status !== 'DRAFT' && before.status !== 'READY')
      throw new DomainError(
        'BUSINESS_RULE',
        'INVALID_TRANSITION',
        'Hanya delivery DRAFT/READY yang bisa dibatalkan',
      );
    await r.deliveries.cancelDelivery(id, actor);
    const after = (await r.deliveries.findById(id))!;
    await r.audit.log({
      userId: actor,
      entity: 'operation',
      entityId: id,
      action: 'CANCEL',
      before,
      after,
    });
    return after;
  });
}

/** Produk yang sama menambah qty baris yang ada (`findMergeLine`), selain itu baris baru. */
export async function addDeliveryLine(
  uow: UnitOfWork,
  actor: string,
  deliveryId: string,
  input: DeliveryLineCreate,
) {
  return uow.run(async (r) => {
    await authorize(r, actor, MENU_PICKING, 'edit');
    if (!(await r.deliveries.lock(deliveryId)))
      throw new DomainError('NOT_FOUND', undefined, 'Delivery tidak ditemukan');
    const delivery = await loadDelivery(r, deliveryId);
    assertDraft(delivery.status);
    const product = await r.products.findById(input.product_id);
    if (!product) throw new DomainError('NOT_FOUND', undefined, 'Produk tidak ditemukan');
    assertNotTrace(product.traceability);
    const resolvedUomId = input.uom_id ?? product.uom.id;
    const same = findMergeLine(delivery.lines, input.product_id, resolvedUomId);
    const qty = input.qty + Number(same?.qty ?? 0);
    const { qtyBase, lineUom } = await qtyBaseForLine(r, input.product_id, resolvedUomId, qty);
    const amount = { qty: formatUomQty(qty), qtyBase: formatUomQty(qtyBase) };
    let lineId = same?.id;
    if (lineId) await r.deliveries.setLineQty(lineId, amount);
    else
      lineId = await r.deliveries.insertLine({
        operationId: deliveryId,
        productId: input.product_id,
        uomId: lineUom.id,
        ...amount,
      });
    const updated = (await r.deliveries.findById(deliveryId))!;
    await r.audit.log({
      userId: actor,
      entity: 'operation_line',
      entityId: lineId,
      action: same ? 'UPDATE' : 'CREATE',
      before: same,
      after: updated.lines.find((l) => l.id === lineId),
    });
    return updated;
  });
}

export async function deleteDeliveryLine(
  uow: UnitOfWork,
  actor: string,
  deliveryId: string,
  lineId: string,
) {
  return uow.run(async (r) => {
    await authorize(r, actor, MENU_PICKING, 'edit');
    if (!(await r.deliveries.lock(deliveryId)))
      throw new DomainError('NOT_FOUND', undefined, 'Delivery tidak ditemukan');
    const delivery = await loadDelivery(r, deliveryId);
    assertDraft(delivery.status);
    const line = delivery.lines.find((l) => l.id === lineId);
    if (!line) throw new DomainError('NOT_FOUND', undefined, 'Baris tidak ditemukan');
    await r.deliveries.deleteLine(lineId, deliveryId);
    const updated = (await r.deliveries.findById(deliveryId))!;
    await r.audit.log({
      userId: actor,
      entity: 'operation_line',
      entityId: lineId,
      action: 'DELETE',
      before: line,
    });
    return updated;
  });
}

export async function allocateDeliveryLine(
  uow: UnitOfWork,
  actor: string,
  deliveryId: string,
  lineId: string,
  input: DeliveryAllocate,
) {
  return uow.run(async (r) => {
    await authorize(r, actor, MENU_PICKING, 'edit');
    if (!(await r.deliveries.lock(deliveryId)))
      throw new DomainError('NOT_FOUND', undefined, 'Delivery tidak ditemukan');
    const delivery = await loadDelivery(r, deliveryId);
    assertDraft(delivery.status);
    const line = delivery.lines.find((l) => l.id === lineId);
    if (!line || line.status !== 'PENDING')
      throw new DomainError('NOT_FOUND', undefined, 'Baris tidak ditemukan');
    assertNotTrace(line.product.traceability);
    const loc = await r.locations.findById(input.location_id);
    if (!loc || !loc.is_usable || loc.type !== 'STOCK')
      throw new DomainError(
        'BUSINESS_RULE',
        'INVALID_BIN',
        'Bin harus tipe STOCK dan dapat dipakai',
      );
    if (loc.warehouse?.id !== delivery.warehouse.id)
      throw new DomainError(
        'BUSINESS_RULE',
        'INVALID_BIN',
        'Bin harus di gudang delivery yang sama',
      );
    const available = await r.deliveries.availableQtyAt(line.product.id, input.location_id);
    if (available + 1e-9 < Number(line.qty_base))
      throw new DomainError(
        'BUSINESS_RULE',
        'INSUFFICIENT_STOCK',
        'Stok AVAILABLE di bin tidak cukup untuk baris ini',
      );
    await r.deliveries.setLineFromLocation(lineId, input.location_id);
    const after = (await r.deliveries.findById(deliveryId))!;
    await r.audit.log({
      userId: actor,
      entity: 'operation_line',
      entityId: lineId,
      action: 'ALLOCATE',
      after: after.lines.find((l) => l.id === lineId),
    });
    return after;
  });
}

export async function markDeliveryReady(uow: UnitOfWork, actor: string, id: string) {
  return uow.run(async (r) => {
    await authorize(r, actor, MENU_PICKING, 'edit');
    if (!(await r.deliveries.lock(id)))
      throw new DomainError('NOT_FOUND', undefined, 'Delivery tidak ditemukan');
    const before = await loadDelivery(r, id);
    if (before.status !== 'DRAFT')
      throw new DomainError(
        'BUSINESS_RULE',
        'INVALID_TRANSITION',
        'Hanya delivery DRAFT yang bisa di-ready',
      );
    if (before.lines.length === 0)
      throw new DomainError('BUSINESS_RULE', undefined, 'Delivery harus punya minimal satu baris');
    for (const line of before.lines) {
      assertNotTrace(line.product.traceability);
      if (!line.from_location)
        throw new DomainError(
          'BUSINESS_RULE',
          undefined,
          'Semua baris harus punya bin sumber (allocate)',
        );
    }
    const now = new Date();
    await r.deliveries.markReady(id, now);
    const after = (await r.deliveries.findById(id))!;
    await r.audit.log({
      userId: actor,
      entity: 'operation',
      entityId: id,
      action: 'READY',
      before,
      after,
    });
    return after;
  });
}

export async function listDeliveryQueue(uow: UnitOfWork, actor: string, q: DeliveryQueueQuery) {
  return uow.run(async (r) => {
    await authorize(r, actor, MENU_DELIVERIES, 'view');
    return r.deliveries.listQueue(q);
  });
}

export async function confirmDelivery(uow: UnitOfWork, actor: string, id: string) {
  return uow.run(async (r) => {
    await authorize(r, actor, MENU_DELIVERIES, 'edit');
    if (!(await r.deliveries.lock(id)))
      throw new DomainError('NOT_FOUND', undefined, 'Delivery tidak ditemukan');
    const before = await loadDelivery(r, id);
    if (before.status !== 'READY' || !before.submitted_at)
      throw new DomainError(
        'BUSINESS_RULE',
        'INVALID_TRANSITION',
        'Konfirmasi hanya untuk delivery READY',
      );
    const virtId =
      (await r.deliveries.findSystemLocationId(VIRT_CUSTOMER_CODE)) ??
      (await r.deliveries.findOperationTypeByCode(OP_TYPE_CODE))?.default_dest_location_id;
    if (!virtId)
      throw new DomainError('NOT_FOUND', undefined, 'Lokasi VIRT-CUSTOMER tidak ditemukan');
    for (const line of before.lines) {
      assertNotTrace(line.product.traceability);
      if (!line.from_location)
        throw new DomainError('BUSINESS_RULE', undefined, 'Semua baris harus punya bin sumber');
    }
    const now = new Date();
    const taken = [];
    for (const line of before.lines) {
      const consumed = await r.deliveries.consumeAvailable({
        productId: line.product.id,
        locationId: line.from_location!.id,
        qty: line.qty_base,
      });
      if (!consumed)
        throw new DomainError(
          'BUSINESS_RULE',
          'INSUFFICIENT_STOCK',
          'Stok AVAILABLE tidak cukup saat konfirmasi',
        );
      const uomId = await ledgerUomId(r, line.product.id);
      taken.push(...consumed.map((part) => ({ ...part, line, uomId, destId: virtId })));
      await r.deliveries.setLineDone(line.id, line.qty_base);
    }
    const plan = await planHus(taken, (huId) => r.deliveries.huHasStock(huId));
    for (const part of taken)
      await r.deliveries.insertStockMove({
        operationId: id,
        productId: part.line.product.id,
        huId: huAtDest(plan, part),
        fromLocationId: part.line.from_location!.id,
        toLocationId: part.destId,
        fromStatus: 'AVAILABLE',
        toStatus: 'AVAILABLE',
        qty: part.qty,
        uomId: part.uomId,
        userId: actor,
        movedAt: now,
      });
    for (const huId of plan.whole.keys()) await r.deliveries.closeHu(huId, 'SHIPPED');
    await r.deliveries.markConfirmed(id, now);
    const after = (await r.deliveries.findById(id))!;
    await r.audit.log({
      userId: actor,
      entity: 'operation',
      entityId: id,
      action: 'CONFIRM',
      before,
      after,
    });
    return after;
  });
}
