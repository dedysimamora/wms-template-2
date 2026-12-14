/**
 * Use-case menu `master_products` (Master Data → Products).
 * Pola: uow.run → authorize → aturan bisnis → tulis → audit,
 * ditambah penyimpanan gambar (FileStorage) yang BUKAN bagian transaksi DB.
 */
import { DomainError } from '@wms/domain';
import {
  PRODUCT_IMAGE_MAX_BYTES,
  type ProductCreate,
  type ProductDto,
  type ProductImageType,
  type ProductListQuery,
  type ProductLookupQuery,
} from '@wms/contracts';
import type { FileStorage, UnitOfWork } from '../ports';
import { authorize, authorizeAnyView } from './authorize';

const MENU = 'master_products';

export type ProductDeps = { uow: UnitOfWork; storage: FileStorage };

/** File gambar mentah dari adapter (multipart) — use-case tidak tahu HTTP. */
export type ProductImageUpload = { bytes: Uint8Array; size: number };

/**
 * Jenis gambar dari "magic bytes" (isi file), BUKAN dari nama/Content-Type kiriman klien
 * yang bisa dipalsukan. null = bukan JPEG/PNG/WebP.
 */
export function sniffImageType(b: Uint8Array): { type: ProductImageType; ext: string } | null {
  const at = (i: number, ...xs: number[]) => xs.every((x, k) => b[i + k] === x);
  if (at(0, 0xff, 0xd8, 0xff)) return { type: 'image/jpeg', ext: 'jpg' };
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))
    return { type: 'image/png', ext: 'png' };
  // RIFF....WEBP
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50))
    return { type: 'image/webp', ext: 'webp' };
  return null;
}

/** Validasi gambar produk: ≤ 2 MB dan benar-benar JPEG/PNG/WebP. */
export function checkProductImage(img: ProductImageUpload) {
  if (img.size > PRODUCT_IMAGE_MAX_BYTES)
    throw new DomainError('VALIDATION_ERROR', 'IMAGE_TOO_LARGE', 'Ukuran gambar maksimal 2 MB');
  const kind = sniffImageType(img.bytes);
  if (!kind)
    throw new DomainError('VALIDATION_ERROR', 'IMAGE_TYPE_INVALID', 'Gambar harus JPEG/PNG/WebP');
  return kind;
}

export async function listProducts(uow: UnitOfWork, actor: string, q: ProductListQuery) {
  return uow.run(async (r) => {
    await authorize(r, actor, MENU, 'view');
    return r.products.list(q);
  });
}

/**
 * Lookup produk untuk baris dokumen: barcode atau Product ID yang PERSIS sama, atau null. Boleh untuk role
 * operasional tanpa hak `master_products`; yang dikembalikan hanya identitas produk.
 */
export async function findProductOption(uow: UnitOfWork, actor: string, q: ProductLookupQuery) {
  return uow.run(async (r) => {
    await authorizeAnyView(r, actor, [
      MENU,
      'inbound_receipts',
      'outbound_picking',
      'internal_transfers',
    ]);
    return r.products.findOptionByCode(q.code);
  });
}

export async function createProduct(
  d: ProductDeps,
  actor: string,
  input: ProductCreate,
  image?: ProductImageUpload,
): Promise<ProductDto> {
  const kind = image ? checkProductImage(image) : null;
  // File disimpan di dalam transaksi (setelah RBAC & aturan lolos) tapi tak ikut rollback →
  // catat key-nya agar bisa dihapus bila transaksi gagal.
  let saved: { key: string; url: string } | null = null;
  try {
    return await d.uow.run(async (r) => {
      await authorize(r, actor, MENU, 'create');

      const uomId = await r.products.uomIdByCode(input.uom_code);
      if (!uomId)
        throw new DomainError(
          'VALIDATION_ERROR',
          'UOM_NOT_FOUND',
          `UOM ${input.uom_code} tidak dikenal`,
        );
      const barcode = input.barcode || undefined;
      if (barcode && (await r.products.barcodeExists(barcode)))
        throw new DomainError('CONFLICT', 'BARCODE_TAKEN', `Barcode ${barcode} sudah dipakai`);

      if (image && kind)
        saved = await d.storage.save({
          folder: 'products',
          ext: kind.ext,
          bytes: image.bytes,
          contentType: kind.type,
        });

      const id = await r.products.insert(
        {
          name: input.name,
          description: input.description || undefined,
          traceability: input.traceability,
          barcode,
          uomId,
          pictureUrl: saved?.url ?? null,
        },
        actor,
      );
      const created = (await r.products.findById(id))!;
      await r.audit.log({
        userId: actor,
        entity: 'product',
        entityId: id,
        action: 'CREATE',
        after: created,
      });
      return created;
    });
  } catch (e) {
    // TS tak melacak assignment di dalam callback → tipe dipulihkan manual.
    const orphan = saved as { key: string } | null;
    if (orphan) await d.storage.remove(orphan.key).catch(() => undefined);
    throw e;
  }
}
