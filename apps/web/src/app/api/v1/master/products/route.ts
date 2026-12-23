import { createProduct, findProductOption, listProducts } from '@wms/application';
import {
  PRODUCT_IMAGE_MAX_BYTES,
  productCreate,
  productListQuery,
  productLookupQuery,
} from '@wms/contracts';
import { DomainError } from '@wms/domain';
import { container } from '@/server/container';
import { authed, ok, paged, parseQuery } from '@/server/http';

/** GET /api/v1/master/products?q=&uom_code=&traceability=&page=&per_page=&sort= */
export const GET = authed(async (ctx) => {
  // lookup ringkas untuk baris dokumen: ?options=true&code= → satu produk atau null
  if (new URL(ctx.req.url).searchParams.get('options') === 'true') {
    const { code } = parseQuery(ctx.req, productLookupQuery);
    return ok(await findProductOption(container().uow, ctx.userId, { code }));
  }
  const q = parseQuery(ctx.req, productListQuery);
  return paged(await listProducts(container().uow, ctx.userId, q), q);
});

/**
 * POST /api/v1/master/products — multipart/form-data (karena ada file gambar):
 *   name, description?, uom_code, traceability, barcode?  (teks, divalidasi `productCreate`)
 *   picture?                                              (file ≤ 2 MB, JPEG/PNG/WebP)
 * Route = adapter tipis: baca form → validasi zod → use-case. Cek isi gambar ada di use-case.
 */
const TEXT_FIELDS = ['name', 'description', 'uom_code', 'traceability', 'barcode'] as const;
/** Ruang untuk field teks + boundary multipart di atas batas gambar. */
const MAX_BODY = PRODUCT_IMAGE_MAX_BYTES + 64 * 1024;

export const POST = authed(async (ctx) => {
  // Tolak lebih awal tanpa membaca body bila jelas kebesaran (Content-Length dari klien).
  if (Number(ctx.req.headers.get('content-length') ?? 0) > MAX_BODY)
    throw new DomainError('VALIDATION_ERROR', 'IMAGE_TOO_LARGE', 'Ukuran gambar maksimal 2 MB');

  let form: FormData;
  try {
    form = await ctx.req.formData();
  } catch {
    throw new DomainError('VALIDATION_ERROR', undefined, 'Body bukan multipart/form-data valid');
  }
  const fields: Record<string, string> = {};
  for (const k of TEXT_FIELDS) {
    const v = form.get(k);
    if (typeof v === 'string' && v.trim() !== '') fields[k] = v;
  }
  const input = productCreate.parse(fields);

  const picture = form.get('picture');
  const image =
    picture instanceof File && picture.size > 0
      ? { bytes: new Uint8Array(await picture.arrayBuffer()), size: picture.size }
      : undefined;

  return ok(await createProduct(container().products, ctx.userId, input, image), { status: 201 });
});
