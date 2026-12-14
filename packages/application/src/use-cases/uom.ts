/**
 * Use-case menu `master_uom` — Master Data → Units of Measure (pola Odoo: Type + Ratio).
 */
import {
  convertUomQty,
  DomainError,
  formatUomQty,
  fromOdooTypeRatio,
  isDomainError,
  suggestUomCode,
} from '@wms/domain';
import type {
  UomCategoryCreate,
  UomCategoryUpdate,
  UomConvertInput,
  UomCreate,
  UomListQuery,
  UomUpdate,
} from '@wms/contracts';
import type { UnitOfWork } from '../ports';
import { authorize } from './authorize';

const MENU = 'master_uom';

function mapOdooInput(uomType: UomCreate['uom_type'], ratio: number) {
  try {
    return fromOdooTypeRatio(uomType, ratio);
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Rasio/tipe tidak valid';
    const reason =
      msg.includes('≥ 1') || msg.includes('ratio harus') ? 'INVALID_RATIO' : 'INVALID_REFERENCE';
    throw new DomainError('BUSINESS_RULE', reason, msg);
  }
}

// ── Kategori ─────────────────────────────────────────────────────────────────

export async function listUomCategories(uow: UnitOfWork, actor: string) {
  return uow.run(async (r) => {
    await authorize(r, actor, MENU, 'view');
    return r.uom.listCategories();
  });
}

export async function createUomCategory(uow: UnitOfWork, actor: string, input: UomCategoryCreate) {
  return uow.run(async (r) => {
    await authorize(r, actor, MENU, 'create');
    if (await r.uom.categoryCodeExists(input.code))
      throw new DomainError('CONFLICT', 'CODE_TAKEN', `Kode kategori ${input.code} sudah dipakai`);
    const id = await r.uom.insertCategory(input);
    const created = (await r.uom.findCategoryById(id))!;
    await r.audit.log({
      userId: actor,
      entity: 'uom_category',
      entityId: id,
      action: 'CREATE',
      after: created,
    });
    return created;
  });
}

export async function updateUomCategory(
  uow: UnitOfWork,
  actor: string,
  id: string,
  input: UomCategoryUpdate,
) {
  return uow.run(async (r) => {
    await authorize(r, actor, MENU, 'edit');
    if (!(await r.uom.lockCategory(id)))
      throw new DomainError('NOT_FOUND', undefined, 'Kategori tidak ditemukan');
    const before = (await r.uom.findCategoryById(id))!;
    await r.uom.updateCategory(id, input);
    const after = (await r.uom.findCategoryById(id))!;
    await r.audit.log({
      userId: actor,
      entity: 'uom_category',
      entityId: id,
      action: 'UPDATE',
      before,
      after,
    });
    return after;
  });
}

export async function deleteUomCategory(uow: UnitOfWork, actor: string, id: string) {
  return uow.run(async (r) => {
    await authorize(r, actor, MENU, 'delete');
    if (!(await r.uom.lockCategory(id)))
      throw new DomainError('NOT_FOUND', undefined, 'Kategori tidak ditemukan');
    const before = (await r.uom.findCategoryById(id))!;
    if (before.uom_count > 0)
      throw new DomainError('CONFLICT', 'IN_USE', 'Kategori masih punya satuan');
    await r.uom.deleteCategory(id);
    await r.audit.log({
      userId: actor,
      entity: 'uom_category',
      entityId: id,
      action: 'DELETE',
      before,
    });
    return { id, deleted: true };
  });
}

// ── Satuan ───────────────────────────────────────────────────────────────────

export async function listUom(uow: UnitOfWork, actor: string, q: UomListQuery) {
  return uow.run(async (r) => {
    await authorize(r, actor, MENU, 'view');
    return r.uom.list(q);
  });
}

/** Lookup aktif untuk dropdown produk. */
export async function listUomOptions(uow: UnitOfWork, actor: string) {
  return uow.run(async (r) => {
    try {
      await authorize(r, actor, MENU, 'view');
    } catch (e) {
      if (!isDomainError(e) || e.code !== 'FORBIDDEN') throw e;
      await authorize(r, actor, 'master_products', 'view');
    }
    return r.uom.listOptions();
  });
}

export async function getUom(uow: UnitOfWork, actor: string, id: string) {
  return uow.run(async (r) => {
    await authorize(r, actor, MENU, 'view');
    const row = await r.uom.findById(id);
    if (!row) throw new DomainError('NOT_FOUND', undefined, 'Satuan tidak ditemukan');
    return row;
  });
}

async function allocateUomCode(
  exists: (code: string) => Promise<boolean>,
  name: string,
  preferred?: string,
): Promise<string> {
  const seed = preferred?.trim() ? preferred.trim().toUpperCase() : suggestUomCode(name);
  if (!(await exists(seed))) return seed;
  // DOZENS → DOZENS_2 … (potong agar ≤ 20)
  for (let i = 2; i < 1000; i++) {
    const suffix = `_${i}`;
    const candidate = `${seed.slice(0, 20 - suffix.length)}${suffix}`;
    if (!(await exists(candidate))) return candidate;
  }
  throw new DomainError('CONFLICT', 'CODE_TAKEN', 'Gagal mengalokasikan kode UOM unik');
}

export async function createUom(uow: UnitOfWork, actor: string, input: UomCreate) {
  return uow.run(async (r) => {
    await authorize(r, actor, MENU, 'create');
    const mapped = mapOdooInput(input.uom_type, input.ratio);
    if (!(await r.uom.findCategoryById(input.category_id)))
      throw new DomainError('NOT_FOUND', undefined, 'Kategori tidak ditemukan');

    const code = await allocateUomCode((c) => r.uom.codeExists(c), input.name, input.code);

    if (mapped.is_reference) {
      const existing = await r.uom.findReferenceInCategory(input.category_id);
      if (existing)
        throw new DomainError(
          'BUSINESS_RULE',
          'INVALID_REFERENCE',
          `Kategori sudah punya referensi ${existing.code}`,
        );
    } else {
      const ref = await r.uom.findReferenceInCategory(input.category_id);
      if (!ref)
        throw new DomainError(
          'BUSINESS_RULE',
          'INVALID_REFERENCE',
          'Buat satuan referensi dulu untuk kategori ini',
        );
    }

    const id = await r.uom.insert({
      code,
      name: input.name,
      category_id: input.category_id,
      ...mapped,
    });
    const created = (await r.uom.findById(id))!;
    await r.audit.log({
      userId: actor,
      entity: 'uom',
      entityId: id,
      action: 'CREATE',
      after: created,
    });
    return created;
  });
}

export async function updateUom(uow: UnitOfWork, actor: string, id: string, input: UomUpdate) {
  return uow.run(async (r) => {
    await authorize(r, actor, MENU, 'edit');
    if (!(await r.uom.lock(id)))
      throw new DomainError('NOT_FOUND', undefined, 'Satuan tidak ditemukan');
    const before = (await r.uom.findById(id))!;

    const nextCategory = input.category_id ?? before.category.id;
    let nextIsRef = before.is_reference;
    let nextRatioToRef = Number(before.ratio_to_ref);

    if (input.uom_type !== undefined || input.ratio !== undefined) {
      const mapped = mapOdooInput(
        input.uom_type ?? before.uom_type,
        input.ratio ?? Number(before.ratio),
      );
      nextIsRef = mapped.is_reference;
      nextRatioToRef = mapped.ratio_to_ref;
    }

    if (input.category_id && input.category_id !== before.category.id) {
      if (!(await r.uom.findCategoryById(input.category_id)))
        throw new DomainError('NOT_FOUND', undefined, 'Kategori tidak ditemukan');
    }

    if (nextIsRef) {
      const existing = await r.uom.findReferenceInCategory(nextCategory);
      if (existing && existing.id !== id)
        throw new DomainError(
          'BUSINESS_RULE',
          'INVALID_REFERENCE',
          `Kategori sudah punya referensi ${existing.code}`,
        );
    } else if (before.is_reference && !nextIsRef) {
      throw new DomainError(
        'BUSINESS_RULE',
        'INVALID_REFERENCE',
        'Tidak bisa melepas referensi — pilih satuan lain sebagai referensi dulu',
      );
    }

    await r.uom.update(id, {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.category_id !== undefined ? { category_id: input.category_id } : {}),
      ...(input.uom_type !== undefined || input.ratio !== undefined
        ? { ratio_to_ref: nextRatioToRef, is_reference: nextIsRef }
        : {}),
      ...(input.is_active !== undefined ? { is_active: input.is_active } : {}),
    });
    const after = (await r.uom.findById(id))!;
    await r.audit.log({
      userId: actor,
      entity: 'uom',
      entityId: id,
      action: 'UPDATE',
      before,
      after,
    });
    return after;
  });
}

export async function deleteUom(uow: UnitOfWork, actor: string, id: string) {
  return uow.run(async (r) => {
    await authorize(r, actor, MENU, 'delete');
    if (!(await r.uom.lock(id)))
      throw new DomainError('NOT_FOUND', undefined, 'Satuan tidak ditemukan');
    const before = (await r.uom.findById(id))!;
    if (before.used) throw new DomainError('CONFLICT', 'IN_USE', 'Satuan masih dipakai produk');
    if (before.is_reference) {
      const siblings = await r.uom.countInCategory(before.category.id);
      if (siblings > 1)
        throw new DomainError(
          'BUSINESS_RULE',
          'INVALID_REFERENCE',
          'Hapus/ubah satuan non-referensi dulu, atau pindahkan referensi',
        );
    }
    await r.uom.delete(id);
    await r.audit.log({
      userId: actor,
      entity: 'uom',
      entityId: id,
      action: 'DELETE',
      before,
    });
    return { id, deleted: true };
  });
}

export async function convertUom(uow: UnitOfWork, actor: string, input: UomConvertInput) {
  return uow.run(async (r) => {
    await authorize(r, actor, MENU, 'view');
    const from = input.from_uom_id
      ? await r.uom.findById(input.from_uom_id)
      : await r.uom.findByCode(input.from_code!);
    const to = input.to_uom_id
      ? await r.uom.findById(input.to_uom_id)
      : await r.uom.findByCode(input.to_code!);
    if (!from || !to) throw new DomainError('NOT_FOUND', 'UOM_NOT_FOUND', 'Satuan tidak ditemukan');
    if (from.category.id !== to.category.id)
      throw new DomainError(
        'BUSINESS_RULE',
        'CATEGORY_MISMATCH',
        'Konversi hanya antar satuan dalam kategori yang sama',
      );
    const result = convertUomQty(input.qty, Number(from.ratio_to_ref), Number(to.ratio_to_ref));
    return {
      qty: formatUomQty(input.qty),
      result: formatUomQty(result),
      from: {
        id: from.id,
        code: from.code,
        name: from.name,
        ratio_to_ref: from.ratio_to_ref,
      },
      to: { id: to.id, code: to.code, name: to.name, ratio_to_ref: to.ratio_to_ref },
      category: from.category,
    };
  });
}
