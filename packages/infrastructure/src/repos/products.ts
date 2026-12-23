import { and, asc, count, desc, eq, ilike, or, sql, type SQL } from 'drizzle-orm';
import { schema } from '@wms/db';
import type { ProductInsert, ProductRepository } from '@wms/application';
import type { ProductDto, ProductListQuery } from '@wms/contracts';
import { iso, likeEscape } from './sql';
import type { Tx } from './tx';

/**
 * Adapter Drizzle menu `master_products`. Baris DB (camelCase) ⇄ DTO API (snake_case).
 * Tanpa aturan bisnis / RBAC — itu tugas use-case.
 */
const { product, uom, appUser } = schema;

const SORTABLE = {
  code: product.code,
  name: product.name,
  created_at: product.createdAt,
} as const;

export class DrizzleProductRepository implements ProductRepository {
  constructor(private readonly tx: Tx) {}

  /** SELECT produk + UOM + pembuat — dipakai list & findById agar bentuk DTO sama. */
  private base() {
    return this.tx
      .select({
        id: product.id,
        code: product.code,
        name: product.name,
        description: product.description,
        pictureUrl: product.pictureUrl,
        traceability: product.traceability,
        barcode: product.barcode,
        createdAt: product.createdAt,
        updatedAt: product.updatedAt,
        uomId: uom.id,
        uomCode: uom.code,
        uomName: uom.name,
        creatorId: appUser.id,
        creatorUsername: appUser.username,
      })
      .from(product)
      .innerJoin(uom, eq(uom.id, product.uomId))
      .leftJoin(appUser, eq(appUser.id, product.createdBy));
  }

  private static dto(r: Awaited<ReturnType<DrizzleProductRepository['base']>>[number]) {
    return {
      id: r.id,
      code: r.code,
      name: r.name,
      description: r.description,
      picture_url: r.pictureUrl,
      uom: { id: r.uomId, code: r.uomCode, name: r.uomName },
      traceability: r.traceability,
      barcode: r.barcode,
      created_by: r.creatorId ? { id: r.creatorId, username: r.creatorUsername! } : null,
      created_at: iso(r.createdAt)!,
      updated_at: iso(r.updatedAt)!,
    } satisfies ProductDto;
  }

  async list(q: ProductListQuery) {
    const conds: SQL[] = [];
    if (q.uom_code) conds.push(eq(uom.code, q.uom_code));
    if (q.traceability) conds.push(eq(product.traceability, q.traceability));
    if (q.q) {
      const like = likeEscape(q.q);
      conds.push(
        or(ilike(product.code, like), ilike(product.name, like), ilike(product.barcode, like))!,
      );
    }
    const filter = conds.length ? and(...conds) : undefined;
    // sort=name | -created_at (default: terbaru dibuat dulu)
    const key = (q.sort?.replace(/^-/, '') ?? 'created_at') as keyof typeof SORTABLE;
    const col = SORTABLE[key] ?? SORTABLE.created_at;
    const dir = q.sort && !q.sort.startsWith('-') ? asc(col) : desc(col);

    const data = await this.base()
      .where(filter)
      .orderBy(dir, asc(product.id))
      .limit(q.per_page)
      .offset((q.page - 1) * q.per_page);
    // Hitung total dengan filter yang sama (join uom diperlukan untuk filter uom_code).
    const [n] = await this.tx
      .select({ n: count() })
      .from(product)
      .innerJoin(uom, eq(uom.id, product.uomId))
      .where(filter);
    return { rows: data.map(DrizzleProductRepository.dto), total: n?.n ?? 0 };
  }

  async findById(id: string) {
    const [r] = await this.base().where(eq(product.id, id)).limit(1);
    return r ? DrizzleProductRepository.dto(r) : null;
  }

  async findOptionByCode(code: string) {
    const [r] = await this.tx
      .select({ id: product.id, code: product.code, name: product.name })
      .from(product)
      .where(or(eq(product.barcode, code), eq(product.code, code.toUpperCase())))
      .orderBy(sql`(${product.barcode} IS NOT DISTINCT FROM ${code}) DESC`)
      .limit(1);
    return r ?? null;
  }

  async uomIdByCode(code: string) {
    const [r] = await this.tx
      .select({ id: uom.id })
      .from(uom)
      .where(and(eq(uom.code, code), eq(uom.isActive, true)))
      .limit(1);
    return r?.id ?? null;
  }

  async barcodeExists(barcode: string) {
    const [r] = await this.tx
      .select({ id: product.id })
      .from(product)
      .where(eq(product.barcode, barcode))
      .limit(1);
    return !!r;
  }

  async insert(p: ProductInsert, createdBy: string) {
    // `code` (Product ID) tidak dikirim → DEFAULT next_product_code() di DB.
    const [r] = await this.tx
      .insert(product)
      .values({
        name: p.name,
        description: p.description ?? null,
        pictureUrl: p.pictureUrl,
        uomId: p.uomId,
        traceability: p.traceability,
        barcode: p.barcode ?? null,
        createdBy,
      })
      .returning({ id: product.id });
    return r!.id;
  }
}
