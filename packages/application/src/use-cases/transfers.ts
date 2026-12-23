/**
 * Internal bin-to-bin transfer — slice DRAFT → set from/to → confirm.
 * Operasi tipe INT_TRANSFER (seed); tanpa inter-site, reservasi, carton break, atau trace BATCH/SERIAL.
 */
import { DomainError, convertUomQty, formatUomQty } from '@wms/domain';
import type {
  TransferCreate,
  TransferLineCreate,
  TransferListQuery,
  TransferSetFrom,
  TransferSetTo,
  TransferUpdate,
} from '@wms/contracts';
import type { UnitOfWork } from '../ports';
import { authorize } from './authorize';
import { huAtDest, planHus } from './hu-identity';
import { ledgerUomId } from './ledger-uom';
import { findMergeLine } from './merge-line';

const MENU = 'internal_transfers';
const OP_TYPE_CODE = 'INT_TRANSFER';
const DOC_SCOPE = 'REF_TRF';

function utcYear(d: Date): number {
  return d.getUTCFullYear();
}

function assertDraft(status: string) {
  if (status !== 'DRAFT')
    throw new DomainError(
      'BUSINESS_RULE',
      'INVALID_TRANSITION',
      'Hanya transfer DRAFT yang bisa diubah',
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

async function loadTransfer(r: Parameters<Parameters<UnitOfWork['run']>[0]>[0], id: string) {
  const row = await r.transfers.findById(id);
  if (!row) throw new DomainError('NOT_FOUND', undefined, 'Transfer tidak ditemukan');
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

async function assertStockBin(
  r: Parameters<Parameters<UnitOfWork['run']>[0]>[0],
  locationId: string,
  warehouseId: string,
  label: string,
) {
  const loc = await r.locations.findById(locationId);
  if (!loc || !loc.is_usable || loc.type !== 'STOCK')
    throw new DomainError(
      'BUSINESS_RULE',
      'INVALID_BIN',
      `${label} harus tipe STOCK dan dapat dipakai`,
    );
  if (loc.warehouse?.id !== warehouseId)
    throw new DomainError(
      'BUSINESS_RULE',
      'INVALID_BIN',
      `${label} harus di gudang transfer yang sama`,
    );
  return loc;
}

export async function listTransfers(uow: UnitOfWork, actor: string, q: TransferListQuery) {
  return uow.run(async (r) => {
    await authorize(r, actor, MENU, 'view');
    return r.transfers.list(q);
  });
}

export async function getTransfer(uow: UnitOfWork, actor: string, id: string) {
  return uow.run(async (r) => {
    await authorize(r, actor, MENU, 'view');
    return loadTransfer(r, id);
  });
}

export async function createTransfer(uow: UnitOfWork, actor: string, input: TransferCreate) {
  return uow.run(async (r) => {
    await authorize(r, actor, MENU, 'create');
    if (!(await r.sites.findWarehouseById(input.warehouse_id)))
      throw new DomainError('NOT_FOUND', undefined, 'Gudang tidak ditemukan');
    const opType = await r.transfers.findOperationTypeByCode(OP_TYPE_CODE);
    if (!opType)
      throw new DomainError('NOT_FOUND', undefined, 'Tipe operasi transfer tidak dikonfigurasi');
    const now = new Date();
    const seq = await r.transfers.nextDocSeq(DOC_SCOPE, utcYear(now));
    const refNo = `TRF-${utcYear(now)}-${String(seq).padStart(6, '0')}`;
    const id = await r.transfers.insertTransfer({
      operationTypeId: opType.id,
      refNo,
      warehouseId: input.warehouse_id,
      note: input.note ?? null,
      createdBy: actor,
    });
    const created = (await r.transfers.findById(id))!;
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

export async function updateTransfer(
  uow: UnitOfWork,
  actor: string,
  id: string,
  input: TransferUpdate,
) {
  return uow.run(async (r) => {
    await authorize(r, actor, MENU, 'edit');
    if (!(await r.transfers.lock(id)))
      throw new DomainError('NOT_FOUND', undefined, 'Transfer tidak ditemukan');
    const before = await loadTransfer(r, id);
    assertDraft(before.status);
    await r.transfers.updateTransferHeader(id, input);
    const after = (await r.transfers.findById(id))!;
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

export async function cancelTransfer(uow: UnitOfWork, actor: string, id: string) {
  return uow.run(async (r) => {
    await authorize(r, actor, MENU, 'edit');
    if (!(await r.transfers.lock(id)))
      throw new DomainError('NOT_FOUND', undefined, 'Transfer tidak ditemukan');
    const before = await loadTransfer(r, id);
    assertDraft(before.status);
    await r.transfers.cancelTransfer(id, actor);
    const after = (await r.transfers.findById(id))!;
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
export async function addTransferLine(
  uow: UnitOfWork,
  actor: string,
  transferId: string,
  input: TransferLineCreate,
) {
  return uow.run(async (r) => {
    await authorize(r, actor, MENU, 'edit');
    if (!(await r.transfers.lock(transferId)))
      throw new DomainError('NOT_FOUND', undefined, 'Transfer tidak ditemukan');
    const transfer = await loadTransfer(r, transferId);
    assertDraft(transfer.status);
    const product = await r.products.findById(input.product_id);
    if (!product) throw new DomainError('NOT_FOUND', undefined, 'Produk tidak ditemukan');
    assertNotTrace(product.traceability);
    const resolvedUomId = input.uom_id ?? product.uom.id;
    const same = findMergeLine(transfer.lines, input.product_id, resolvedUomId);
    const qty = input.qty + Number(same?.qty ?? 0);
    const { qtyBase, lineUom } = await qtyBaseForLine(r, input.product_id, resolvedUomId, qty);
    const amount = { qty: formatUomQty(qty), qtyBase: formatUomQty(qtyBase) };
    let lineId = same?.id;
    if (lineId) await r.transfers.setLineQty(lineId, amount);
    else
      lineId = await r.transfers.insertLine({
        operationId: transferId,
        productId: input.product_id,
        uomId: lineUom.id,
        ...amount,
      });
    const updated = (await r.transfers.findById(transferId))!;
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

export async function deleteTransferLine(
  uow: UnitOfWork,
  actor: string,
  transferId: string,
  lineId: string,
) {
  return uow.run(async (r) => {
    await authorize(r, actor, MENU, 'edit');
    if (!(await r.transfers.lock(transferId)))
      throw new DomainError('NOT_FOUND', undefined, 'Transfer tidak ditemukan');
    const transfer = await loadTransfer(r, transferId);
    assertDraft(transfer.status);
    const line = transfer.lines.find((l) => l.id === lineId);
    if (!line) throw new DomainError('NOT_FOUND', undefined, 'Baris tidak ditemukan');
    await r.transfers.deleteLine(lineId, transferId);
    const updated = (await r.transfers.findById(transferId))!;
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

export async function setTransferLineFrom(
  uow: UnitOfWork,
  actor: string,
  transferId: string,
  lineId: string,
  input: TransferSetFrom,
) {
  return uow.run(async (r) => {
    await authorize(r, actor, MENU, 'edit');
    if (!(await r.transfers.lock(transferId)))
      throw new DomainError('NOT_FOUND', undefined, 'Transfer tidak ditemukan');
    const transfer = await loadTransfer(r, transferId);
    assertDraft(transfer.status);
    const line = transfer.lines.find((l) => l.id === lineId);
    if (!line || line.status !== 'PENDING')
      throw new DomainError('NOT_FOUND', undefined, 'Baris tidak ditemukan');
    assertNotTrace(line.product.traceability);
    await assertStockBin(r, input.location_id, transfer.warehouse.id, 'Bin sumber');
    if (line.to_location && line.to_location.id === input.location_id)
      throw new DomainError('BUSINESS_RULE', 'INVALID_BIN', 'Bin sumber dan tujuan harus berbeda');
    const available = await r.transfers.availableQtyAt(line.product.id, input.location_id);
    if (available + 1e-9 < Number(line.qty_base))
      throw new DomainError(
        'BUSINESS_RULE',
        'INSUFFICIENT_STOCK',
        'Stok AVAILABLE di bin sumber tidak cukup',
      );
    await r.transfers.setLineFromLocation(lineId, input.location_id);
    const after = (await r.transfers.findById(transferId))!;
    await r.audit.log({
      userId: actor,
      entity: 'operation_line',
      entityId: lineId,
      action: 'SET_FROM',
      after: after.lines.find((l) => l.id === lineId),
    });
    return after;
  });
}

export async function setTransferLineTo(
  uow: UnitOfWork,
  actor: string,
  transferId: string,
  lineId: string,
  input: TransferSetTo,
) {
  return uow.run(async (r) => {
    await authorize(r, actor, MENU, 'edit');
    if (!(await r.transfers.lock(transferId)))
      throw new DomainError('NOT_FOUND', undefined, 'Transfer tidak ditemukan');
    const transfer = await loadTransfer(r, transferId);
    assertDraft(transfer.status);
    const line = transfer.lines.find((l) => l.id === lineId);
    if (!line || line.status !== 'PENDING')
      throw new DomainError('NOT_FOUND', undefined, 'Baris tidak ditemukan');
    await assertStockBin(r, input.location_id, transfer.warehouse.id, 'Bin tujuan');
    if (line.from_location && line.from_location.id === input.location_id)
      throw new DomainError('BUSINESS_RULE', 'INVALID_BIN', 'Bin sumber dan tujuan harus berbeda');
    await r.transfers.setLineToLocation(lineId, input.location_id);
    const after = (await r.transfers.findById(transferId))!;
    await r.audit.log({
      userId: actor,
      entity: 'operation_line',
      entityId: lineId,
      action: 'SET_TO',
      after: after.lines.find((l) => l.id === lineId),
    });
    return after;
  });
}

export async function confirmTransfer(uow: UnitOfWork, actor: string, id: string) {
  return uow.run(async (r) => {
    await authorize(r, actor, MENU, 'edit');
    if (!(await r.transfers.lock(id)))
      throw new DomainError('NOT_FOUND', undefined, 'Transfer tidak ditemukan');
    const before = await loadTransfer(r, id);
    if (before.status !== 'DRAFT')
      throw new DomainError(
        'BUSINESS_RULE',
        'INVALID_TRANSITION',
        'Konfirmasi hanya untuk transfer DRAFT',
      );
    if (before.lines.length === 0)
      throw new DomainError('BUSINESS_RULE', undefined, 'Transfer harus punya minimal satu baris');
    for (const line of before.lines) {
      assertNotTrace(line.product.traceability);
      if (!line.from_location || !line.to_location)
        throw new DomainError(
          'BUSINESS_RULE',
          undefined,
          'Semua baris harus punya bin sumber dan tujuan',
        );
      if (line.from_location.id === line.to_location.id)
        throw new DomainError(
          'BUSINESS_RULE',
          'INVALID_BIN',
          'Bin sumber dan tujuan harus berbeda',
        );
    }
    const now = new Date();
    const taken = [];
    for (const line of before.lines) {
      const consumed = await r.transfers.consumeAvailable({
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
      taken.push(
        ...consumed.map((part) => ({ ...part, line, uomId, destId: line.to_location!.id })),
      );
      await r.transfers.setLineDone(line.id, line.qty_base);
    }
    const plan = await planHus(taken, (huId) => r.transfers.huHasStock(huId));
    for (const part of taken) {
      const huId = huAtDest(plan, part);
      await r.transfers.addQuantAvailable({
        productId: part.line.product.id,
        locationId: part.destId,
        huId,
        qty: part.qty,
      });
      await r.transfers.insertStockMove({
        operationId: id,
        productId: part.line.product.id,
        huId,
        fromLocationId: part.line.from_location!.id,
        toLocationId: part.destId,
        fromStatus: 'AVAILABLE',
        toStatus: 'AVAILABLE',
        qty: part.qty,
        uomId: part.uomId,
        userId: actor,
        movedAt: now,
      });
    }
    for (const [huId, destId] of plan.whole) await r.transfers.moveHu(huId, destId);
    for (const huId of plan.emptied) await r.transfers.closeHu(huId, 'EMPTY');
    await r.transfers.markConfirmed(id, now);
    const after = (await r.transfers.findById(id))!;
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
