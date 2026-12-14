import { and, asc, count, eq, ilike, or, sql } from 'drizzle-orm';
import { schema } from '@wms/db';
import type {
  UomCategoryCreate,
  UomCategoryDto,
  UomCategoryUpdate,
  UomDto,
  UomListQuery,
  UomOptionDto,
  UomWrite,
} from '@wms/contracts';
import type { UomRepository } from '@wms/application';
import { formatUomQty, toOdooTypeRatio } from '@wms/domain';
import type { Tx } from './tx';

const { uom, uomCategory } = schema;

function enrichUom(r: {
  id: string;
  code: string;
  name: string;
  ratioToRef: string;
  isReference: boolean;
  isActive: boolean;
  createdAt: string;
  categoryId: string;
  categoryCode: string;
  categoryName: string;
  used: boolean;
}): UomDto {
  const odoo = toOdooTypeRatio(Number(r.ratioToRef), r.isReference);
  return {
    id: r.id,
    code: r.code,
    name: r.name,
    category: { id: r.categoryId, code: r.categoryCode, name: r.categoryName },
    ratio_to_ref: r.ratioToRef,
    is_reference: r.isReference,
    uom_type: odoo.uom_type,
    ratio: formatUomQty(odoo.ratio),
    is_active: r.isActive,
    used: r.used,
    created_at: r.createdAt,
  };
}

export class DrizzleUomRepository implements UomRepository {
  constructor(private readonly tx: Tx) {}

  async listCategories() {
    const rows = await this.tx
      .select({
        id: uomCategory.id,
        code: uomCategory.code,
        name: uomCategory.name,
        createdAt: uomCategory.createdAt,
        uomCount: sql<number>`(SELECT count(*)::int FROM uom WHERE uom.category_id = ${uomCategory.id})`,
      })
      .from(uomCategory)
      .orderBy(asc(uomCategory.code));
    const tags = await this.tagsByQuery();
    return rows.map((r) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      uom_count: Number(r.uomCount),
      uoms: tags.get(r.id) ?? [],
      created_at: r.createdAt,
    }));
  }

  private async tagsByQuery() {
    const rows = await this.tx
      .select({
        id: uom.id,
        categoryId: uom.categoryId,
        code: uom.code,
        name: uom.name,
        isReference: uom.isReference,
        isActive: uom.isActive,
      })
      .from(uom)
      .orderBy(asc(uom.code));
    const map = new Map<string, UomCategoryDto['uoms']>();
    for (const row of rows) {
      const list = map.get(row.categoryId) ?? [];
      list.push({
        id: row.id,
        code: row.code,
        name: row.name,
        is_reference: row.isReference,
        is_active: row.isActive,
      });
      map.set(row.categoryId, list);
    }
    return map;
  }

  async findCategoryById(id: string) {
    const [r] = await this.tx
      .select({
        id: uomCategory.id,
        code: uomCategory.code,
        name: uomCategory.name,
        createdAt: uomCategory.createdAt,
        uomCount: sql<number>`(SELECT count(*)::int FROM uom WHERE uom.category_id = ${uomCategory.id})`,
      })
      .from(uomCategory)
      .where(eq(uomCategory.id, id))
      .limit(1);
    if (!r) return null;
    const tags = await this.tagsByQuery();
    return {
      id: r.id,
      code: r.code,
      name: r.name,
      uom_count: Number(r.uomCount),
      uoms: tags.get(r.id) ?? [],
      created_at: r.createdAt,
    };
  }

  async categoryCodeExists(code: string) {
    const [r] = await this.tx
      .select({ id: uomCategory.id })
      .from(uomCategory)
      .where(eq(uomCategory.code, code))
      .limit(1);
    return !!r;
  }

  async insertCategory(p: UomCategoryCreate) {
    const [r] = await this.tx
      .insert(uomCategory)
      .values({ code: p.code, name: p.name })
      .returning({ id: uomCategory.id });
    return r!.id;
  }

  async updateCategory(id: string, p: UomCategoryUpdate) {
    await this.tx
      .update(uomCategory)
      .set({ ...(p.name !== undefined ? { name: p.name } : {}) })
      .where(eq(uomCategory.id, id));
  }

  async lockCategory(id: string) {
    const [row] = await this.tx
      .select({ id: uomCategory.id })
      .from(uomCategory)
      .where(eq(uomCategory.id, id))
      .for('update')
      .limit(1);
    return !!row;
  }

  async deleteCategory(id: string) {
    await this.tx.delete(uomCategory).where(eq(uomCategory.id, id));
  }

  private baseSelect() {
    return this.tx
      .select({
        id: uom.id,
        code: uom.code,
        name: uom.name,
        ratioToRef: uom.ratioToRef,
        isReference: uom.isReference,
        isActive: uom.isActive,
        createdAt: uom.createdAt,
        categoryId: uomCategory.id,
        categoryCode: uomCategory.code,
        categoryName: uomCategory.name,
        used: sql<boolean>`EXISTS (SELECT 1 FROM product WHERE product.uom_id = ${uom.id})`,
      })
      .from(uom)
      .innerJoin(uomCategory, eq(uomCategory.id, uom.categoryId));
  }

  async list(q: UomListQuery) {
    const conds = [];
    if (q.category_id) conds.push(eq(uom.categoryId, q.category_id));
    if (q.active === true) conds.push(eq(uom.isActive, true));
    if (q.active === false) conds.push(eq(uom.isActive, false));
    if (q.q) {
      const like = `%${q.q}%`;
      conds.push(or(ilike(uom.code, like), ilike(uom.name, like))!);
    }
    const where = conds.length ? and(...conds) : undefined;
    const page = q.page ?? 1;
    const per = q.per_page ?? 50;
    const rows = await this.baseSelect()
      .where(where)
      .orderBy(asc(uomCategory.code), asc(uom.code))
      .limit(per)
      .offset((page - 1) * per);
    const [tot] = await this.tx
      .select({ n: count() })
      .from(uom)
      .innerJoin(uomCategory, eq(uomCategory.id, uom.categoryId))
      .where(where);
    return { rows: rows.map(enrichUom), total: tot?.n ?? 0 };
  }

  async listOptions(): Promise<UomOptionDto[]> {
    const rows = await this.tx
      .select({ code: uom.code, name: uom.name })
      .from(uom)
      .where(eq(uom.isActive, true))
      .orderBy(asc(uom.code));
    return rows;
  }

  async findById(id: string) {
    const [r] = await this.baseSelect().where(eq(uom.id, id)).limit(1);
    return r ? enrichUom(r) : null;
  }

  async findByCode(code: string) {
    const [r] = await this.baseSelect().where(eq(uom.code, code)).limit(1);
    return r ? enrichUom(r) : null;
  }

  async codeExists(code: string) {
    const [r] = await this.tx.select({ id: uom.id }).from(uom).where(eq(uom.code, code)).limit(1);
    return !!r;
  }

  async findReferenceInCategory(categoryId: string) {
    const [r] = await this.tx
      .select({ id: uom.id, code: uom.code })
      .from(uom)
      .where(and(eq(uom.categoryId, categoryId), eq(uom.isReference, true)))
      .limit(1);
    return r ?? null;
  }

  async countInCategory(categoryId: string) {
    const [r] = await this.tx
      .select({ n: count() })
      .from(uom)
      .where(eq(uom.categoryId, categoryId));
    return r?.n ?? 0;
  }

  async insert(p: UomWrite) {
    const [r] = await this.tx
      .insert(uom)
      .values({
        code: p.code,
        name: p.name,
        categoryId: p.category_id,
        ratioToRef: String(p.ratio_to_ref),
        isReference: p.is_reference,
      })
      .returning({ id: uom.id });
    return r!.id;
  }

  async update(
    id: string,
    p: Partial<Pick<UomWrite, 'name' | 'category_id' | 'ratio_to_ref' | 'is_reference'>> & {
      is_active?: boolean;
    },
  ) {
    await this.tx
      .update(uom)
      .set({
        ...(p.name !== undefined ? { name: p.name } : {}),
        ...(p.category_id !== undefined ? { categoryId: p.category_id } : {}),
        ...(p.ratio_to_ref !== undefined ? { ratioToRef: String(p.ratio_to_ref) } : {}),
        ...(p.is_reference !== undefined ? { isReference: p.is_reference } : {}),
        ...(p.is_active !== undefined ? { isActive: p.is_active } : {}),
      })
      .where(eq(uom.id, id));
  }

  async lock(id: string) {
    const [row] = await this.tx
      .select({ id: uom.id })
      .from(uom)
      .where(eq(uom.id, id))
      .for('update')
      .limit(1);
    return !!row;
  }

  async delete(id: string) {
    await this.tx.delete(uom).where(eq(uom.id, id));
  }
}
