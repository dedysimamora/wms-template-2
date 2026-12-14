'use client';
import type { ProductCreate, ProductDto, ProductListQuery, ProductOptionDto } from '@wms/contracts';
import { qs } from '@/lib/qs';
import { api } from '@/services/http';

/** Lapisan service FE fitur Products: satu-satunya tempat fitur ini memanggil API. */
const PATH = '/api/v1/master/products';

export const productKeys = {
  all: ['products'] as const,
  list: (q: Partial<ProductListQuery>) => ['products', 'list', q] as const,
};

export const fetchProducts = (q: Partial<ProductListQuery>) =>
  api<ProductDto[]>(`${PATH}?${qs(q)}`);

/**
 * Produk yang barcode atau Product ID-nya PERSIS sama dengan `code`, atau `undefined`. Pencocokan dilakukan
 * server, dan boleh untuk role operasional yang tidak punya menu Produk.
 */
export async function findProductByCode(code: string): Promise<ProductOptionDto | undefined> {
  const c = code.trim();
  if (!c) return undefined;
  const { data } = await api<ProductOptionDto | null>(`${PATH}?${qs({ options: true, code: c })}`);
  return data ?? undefined;
}

/**
 * Kirim multipart/form-data (field teks + file gambar opsional). Content-Type TIDAK diset manual —
 * browser menambahkan boundary multipart sendiri.
 */
export function createProductApi(p: ProductCreate, picture: File | null) {
  const form = new FormData();
  for (const [k, v] of Object.entries(p)) if (v) form.append(k, v);
  if (picture) form.append('picture', picture);
  return api<ProductDto>(PATH, { method: 'POST', body: form }).then((r) => r.data);
}
