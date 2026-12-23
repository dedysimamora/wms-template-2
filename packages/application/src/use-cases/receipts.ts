/**
 * Inbound receipt manual — slice DRAFT → submit (LPN) → putaway → confirm.
 * Operasi tipe RCV_SUPPLIER (seed); tanpa PO/ERP, QA quarantine, atau trace BATCH/SERIAL di slice ini.
 */
import { DomainError, convertUomQty, formatUomQty } from '@wms/domain';
import type {
  PutawayListQuery,
  ReceiptCreate,
  ReceiptLineCreate,
  ReceiptListQuery,
  ReceiptUpdate,
} from '@wms/contracts';
import type { UnitOfWork } from '../ports';
import { authorize } from './authorize';
import { ledgerUomId } from './ledger-uom';
import { findMergeLine } from './merge-line';

const MENU_RECEIPTS = 'inbound_receipts';
const MENU_PUTAWAY = 'inbound_putaway';
const OP_TYPE_CODE = 'RCV_SUPPLIER';
const VIRT_SUPPLIER_CODE = 'VIRT-SUPPLIER';
const DOC_SCOPE_RCV = 'REF_RCV';
const DOC_SCOPE_LPN = 'LPN';

function utcYear(d: Date): number {
  return d.getUTCFullYear();
}

function assertDraft(status: string) {
  if (status !== 'DRAFT')
    throw new DomainError(
      'BUSINESS_RULE',
      'INVALID_TRANSITION',
      'Hanya receipt DRAFT yang bisa diubah',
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

async function loadReceipt(r: Parameters<Parameters<UnitOfWork['run']>[0]>[0], id: string) {
  const row = await r.receipts.findById(id);
  if (!row) throw new DomainError('NOT_FOUND', undefined, 'Receipt tidak ditemukan');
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
  return { product, qtyBase: base, lineUom, productUom };
}

export async function listReceipts(uow: UnitOfWork, actor: string, q: ReceiptListQuery) {
  return uow.run(async (r) => {
    await authorize(r, actor, MENU_RECEIPTS, 'view');
    return r.receipts.list(q);
  });
}

export async function getReceipt(uow: UnitOfWork, actor: string, id: string) {
  return uow.run(async (r) => {
    await authorize(r, actor, MENU_RECEIPTS, 'view');
    return loadReceipt(r, id);
  });
}

export async function createReceipt(uow: UnitOfWork, actor: string, input: ReceiptCreate) {
  return uow.run(async (r) => {
    await authorize(r, actor, MENU_RECEIPTS, 'create');
    if (!(await r.sites.findWarehouseById(input.warehouse_id)))
      throw new DomainError('NOT_FOUND', undefined, 'Gudang tidak ditemukan');
    if (input.partner_id && !(await r.receipts.findPartnerById(input.partner_id)))
      throw new DomainError('NOT_FOUND', undefined, 'Partner tidak ditemukan');
    const opType = await r.receipts.findOperationTypeByCode(OP_TYPE_CODE);
    if (!opType)
      throw new DomainError('NOT_FOUND', undefined, 'Tipe operasi receipt tidak dikonfigurasi');
    const now = new Date();
    const seq = await r.receipts.nextDocSeq(DOC_SCOPE_RCV, utcYear(now));
    const refNo = `RCV-${utcYear(now)}-${String(seq).padStart(6, '0')}`;
    const id = await r.receipts.insertReceipt({
      operationTypeId: opType.id,
      refNo,
      warehouseId: input.warehouse_id,
      partnerId: input.partner_id ?? null,
      note: input.note ?? null,
      createdBy: actor,
    });
    const created = (await r.receipts.findById(id))!;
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

export async function updateReceipt(
  uow: UnitOfWork,
  actor: string,
  id: string,
  input: ReceiptUpdate,
) {
  return uow.run(async (r) => {
    await authorize(r, actor, MENU_RECEIPTS, 'edit');
    if (!(await r.receipts.lock(id)))
      throw new DomainError('NOT_FOUND', undefined, 'Receipt tidak ditemukan');
    const before = await loadReceipt(r, id);
    assertDraft(before.status);
    if (input.partner_id && !(await r.receipts.findPartnerById(input.partner_id)))
      throw new DomainError('NOT_FOUND', undefined, 'Partner tidak ditemukan');
    await r.receipts.updateReceiptHeader(id, input);
    const after = (await r.receipts.findById(id))!;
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

export async function cancelReceipt(uow: UnitOfWork, actor: string, id: string) {
  return uow.run(async (r) => {
    await authorize(r, actor, MENU_RECEIPTS, 'edit');
    if (!(await r.receipts.lock(id)))
      throw new DomainError('NOT_FOUND', undefined, 'Receipt tidak ditemukan');
    const before = await loadReceipt(r, id);
    assertDraft(before.status);
    await r.receipts.cancelReceipt(id, actor);
    const after = (await r.receipts.findById(id))!;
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
export async function addReceiptLine(
  uow: UnitOfWork,
  actor: string,
  receiptId: string,
  input: ReceiptLineCreate,
) {
  return uow.run(async (r) => {
    await authorize(r, actor, MENU_RECEIPTS, 'edit');
    if (!(await r.receipts.lock(receiptId)))
      throw new DomainError('NOT_FOUND', undefined, 'Receipt tidak ditemukan');
    const receipt = await loadReceipt(r, receiptId);
    assertDraft(receipt.status);
    const product = await r.products.findById(input.product_id);
    if (!product) throw new DomainError('NOT_FOUND', undefined, 'Produk tidak ditemukan');
    assertNotTrace(product.traceability);
    const resolvedUomId = input.uom_id ?? product.uom.id;
    const same = findMergeLine(receipt.lines, input.product_id, resolvedUomId);
    const qty = input.qty + Number(same?.qty ?? 0);
    const { qtyBase, lineUom } = await qtyBaseForLine(r, input.product_id, resolvedUomId, qty);
    const amount = { qty: formatUomQty(qty), qtyBase: formatUomQty(qtyBase) };
    let lineId = same?.id;
    if (lineId) await r.receipts.setLineQty(lineId, amount);
    else
      lineId = await r.receipts.insertLine({
        operationId: receiptId,
        productId: input.product_id,
        uomId: lineUom.id,
        ...amount,
      });
    const updated = (await r.receipts.findById(receiptId))!;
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

export async function deleteReceiptLine(
  uow: UnitOfWork,
  actor: string,
  receiptId: string,
  lineId: string,
) {
  return uow.run(async (r) => {
    await authorize(r, actor, MENU_RECEIPTS, 'edit');
    if (!(await r.receipts.lock(receiptId)))
      throw new DomainError('NOT_FOUND', undefined, 'Receipt tidak ditemukan');
    const receipt = await loadReceipt(r, receiptId);
    assertDraft(receipt.status);
    const line = receipt.lines.find((l) => l.id === lineId);
    if (!line) throw new DomainError('NOT_FOUND', undefined, 'Baris tidak ditemukan');
    await r.receipts.deleteLine(lineId, receiptId);
    const updated = (await r.receipts.findById(receiptId))!;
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

export async function submitReceipt(uow: UnitOfWork, actor: string, id: string) {
  return uow.run(async (r) => {
    await authorize(r, actor, MENU_RECEIPTS, 'edit');
    if (!(await r.receipts.lock(id)))
      throw new DomainError('NOT_FOUND', undefined, 'Receipt tidak ditemukan');
    const before = await loadReceipt(r, id);
    if (before.status !== 'DRAFT')
      throw new DomainError(
        'BUSINESS_RULE',
        'INVALID_TRANSITION',
        'Hanya receipt DRAFT yang bisa disubmit',
      );
    if (before.lines.length === 0)
      throw new DomainError('BUSINESS_RULE', undefined, 'Receipt harus punya minimal satu baris');
    const srcLoc =
      (await r.receipts.findSystemLocationId(VIRT_SUPPLIER_CODE)) ??
      (await r.receipts.findOperationTypeByCode(OP_TYPE_CODE))?.default_src_location_id;
    if (!srcLoc)
      throw new DomainError('NOT_FOUND', undefined, 'Lokasi VIRT-SUPPLIER tidak ditemukan');
    for (const line of before.lines) assertNotTrace(line.product.traceability);
    const now = new Date();
    const year = utcYear(now);
    for (const line of before.lines) {
      const seq = await r.receipts.nextDocSeq(DOC_SCOPE_LPN, year);
      const lpnCode = `LPN-${year}-${String(seq).padStart(6, '0')}`;
      const huId = await r.receipts.insertHu({
        code: lpnCode,
        huType: 'PALLET',
        productId: line.product.id,
        status: 'PENDING',
      });
      await r.receipts.setLineHu(line.id, huId, srcLoc);
    }
    await r.receipts.markSubmitted(id, now);
    const after = (await r.receipts.findById(id))!;
    await r.audit.log({
      userId: actor,
      entity: 'operation',
      entityId: id,
      action: 'SUBMIT',
      before,
      after,
    });
    return after;
  });
}

export async function listPutawayQueue(uow: UnitOfWork, actor: string, q: PutawayListQuery) {
  return uow.run(async (r) => {
    await authorize(r, actor, MENU_PUTAWAY, 'view');
    return r.receipts.listPutaway(q);
  });
}

export async function putawayReceiptLine(
  uow: UnitOfWork,
  actor: string,
  receiptId: string,
  lineId: string,
  locationId: string,
) {
  return uow.run(async (r) => {
    await authorize(r, actor, MENU_PUTAWAY, 'edit');
    if (!(await r.receipts.lock(receiptId)))
      throw new DomainError('NOT_FOUND', undefined, 'Receipt tidak ditemukan');
    const receipt = await loadReceipt(r, receiptId);
    if (receipt.status !== 'IN_PROGRESS' || !receipt.submitted_at)
      throw new DomainError(
        'BUSINESS_RULE',
        'INVALID_TRANSITION',
        'Putaway hanya untuk receipt yang sudah disubmit',
      );
    const line = receipt.lines.find((l) => l.id === lineId);
    if (!line || line.status !== 'PENDING')
      throw new DomainError('NOT_FOUND', undefined, 'Baris tidak ditemukan');
    const loc = await r.locations.findById(locationId);
    if (!loc || !loc.is_usable || loc.type !== 'STOCK')
      throw new DomainError(
        'BUSINESS_RULE',
        'INVALID_BIN',
        'Bin harus tipe STOCK dan dapat dipakai',
      );
    if (loc.warehouse?.id !== receipt.warehouse.id)
      throw new DomainError(
        'BUSINESS_RULE',
        'INVALID_BIN',
        'Bin harus di gudang receipt yang sama',
      );
    await r.receipts.updateLinePutaway(lineId, locationId);
    const after = (await r.receipts.findById(receiptId))!;
    await r.audit.log({
      userId: actor,
      entity: 'operation_line',
      entityId: lineId,
      action: 'PUTAWAY',
      after: after.lines.find((l) => l.id === lineId),
    });
    return after;
  });
}

export async function confirmReceipt(uow: UnitOfWork, actor: string, id: string) {
  return uow.run(async (r) => {
    await authorize(r, actor, MENU_PUTAWAY, 'edit');
    if (!(await r.receipts.lock(id)))
      throw new DomainError('NOT_FOUND', undefined, 'Receipt tidak ditemukan');
    const before = await loadReceipt(r, id);
    if (before.status !== 'IN_PROGRESS' || !before.submitted_at)
      throw new DomainError(
        'BUSINESS_RULE',
        'INVALID_TRANSITION',
        'Konfirmasi hanya untuk receipt IN_PROGRESS yang sudah disubmit',
      );
    const virtId =
      (await r.receipts.findSystemLocationId(VIRT_SUPPLIER_CODE)) ??
      (await r.receipts.findOperationTypeByCode(OP_TYPE_CODE))?.default_src_location_id;
    if (!virtId)
      throw new DomainError('NOT_FOUND', undefined, 'Lokasi VIRT-SUPPLIER tidak ditemukan');
    for (const line of before.lines) {
      assertNotTrace(line.product.traceability);
      if (!line.hu || !line.to_location)
        throw new DomainError(
          'BUSINESS_RULE',
          undefined,
          'Semua baris harus punya LPN dan bin tujuan',
        );
    }
    const now = new Date();
    for (const line of before.lines) {
      await r.receipts.addQuantAvailable({
        productId: line.product.id,
        locationId: line.to_location!.id,
        huId: line.hu!.id,
        qty: line.qty_base,
      });
      await r.receipts.insertStockMove({
        operationId: id,
        productId: line.product.id,
        huId: line.hu!.id,
        fromLocationId: virtId,
        toLocationId: line.to_location!.id,
        fromStatus: null,
        toStatus: 'AVAILABLE',
        qty: line.qty_base,
        uomId: await ledgerUomId(r, line.product.id),
        userId: actor,
        movedAt: now,
      });
      await r.receipts.updateHuOnConfirm(line.hu!.id, line.to_location!.id, line.product.id);
      await r.receipts.setLineDone(line.id, line.qty_base);
    }
    await r.receipts.markConfirmed(id, now);
    const after = (await r.receipts.findById(id))!;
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
