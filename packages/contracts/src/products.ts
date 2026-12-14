import { z } from 'zod';
import { listQuery } from './common';

/**
 * Kontrak menu `master_products` (Master Data → Products): daftar (filter + paging) & input produk baru.
 * Dipakai bersama oleh API route (validasi server) dan form FE (validasi klien).
 *
 * Product ID (`code`, mis. PRD-000001) dibuat otomatis oleh DB → tidak ada di input.
 * Gambar dikirim sebagai file (multipart) terpisah dari field teks — lihat PRODUCT_IMAGE_*.
 */

export const PRODUCT_TRACEABILITIES = ['NONE', 'BATCH', 'SERIAL'] as const;
export type ProductTraceability = (typeof PRODUCT_TRACEABILITIES)[number];

/** Batas gambar produk: 2 MB, hanya JPEG/PNG/WebP (dicek di FE dan di server). */
export const PRODUCT_IMAGE_MAX_BYTES = 2 * 1024 * 1024;
export const PRODUCT_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type ProductImageType = (typeof PRODUCT_IMAGE_TYPES)[number];

export const productCreate = z.object({
  name: z.string().trim().min(1, 'wajib diisi').max(150),
  /** Kosong = tidak diisi (disimpan NULL). */
  description: z.string().trim().max(1000).optional(),
  /** Kode UOM (mis. PCS, KG) — server mencari uom.id-nya. */
  uom_code: z
    .string()
    .trim()
    .regex(/^[A-Z0-9_-]{1,20}$/, 'pilih satuan'),
  traceability: z.enum(PRODUCT_TRACEABILITIES),
  /** Opsional & unik. Karakter ASCII tercetak tanpa spasi (EAN/UPC/Code128). Kosong = tidak diisi. */
  barcode: z
    .string()
    .trim()
    .max(64)
    .regex(/^[\x21-\x7E]*$/, 'tanpa spasi / karakter khusus')
    .optional(),
});
export type ProductCreate = z.infer<typeof productCreate>;

/**
 * GET /master/products?q=&uom_code=&traceability=&page=&per_page=&sort=
 * q = cari di Product ID / nama / barcode. sort: code | name | created_at (awalan `-` = menurun;
 * default -created_at = terbaru dulu).
 */
export const productListQuery = listQuery.extend({
  uom_code: z
    .string()
    .trim()
    .regex(/^[A-Z0-9_-]{1,20}$/)
    .optional(),
  traceability: z.enum(PRODUCT_TRACEABILITIES).optional(),
});
export type ProductListQuery = z.infer<typeof productListQuery>;

export type ProductDto = {
  id: string;
  /** Product ID tampil, dibuat otomatis (PRD-000001). */
  code: string;
  name: string;
  description: string | null;
  picture_url: string | null;
  uom: { id: string; code: string; name: string };
  traceability: ProductTraceability;
  barcode: string | null;
  created_by: { id: string; username: string } | null;
  created_at: string;
  updated_at: string;
};

/** GET /master/products?options=true&code= — kode hasil scan/ketik: barcode atau Product ID, harus persis. */
export const productLookupQuery = z.object({ code: z.string().trim().min(1).max(100) });
export type ProductLookupQuery = z.infer<typeof productLookupQuery>;

/** Identitas produk untuk baris dokumen; tanpa data master lain, karena terbuka untuk role operasional. */
export type ProductOptionDto = { id: string; code: string; name: string };
