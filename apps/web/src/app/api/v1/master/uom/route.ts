import { createUom, listUom, listUomOptions } from '@wms/application';
import { uomCreate, uomListQuery } from '@wms/contracts';
import { container } from '@/server/container';
import { authed, ok, paged, parseBody, parseQuery } from '@/server/http';

/** GET /api/v1/master/uom?q=&category_id=&active=&page=&per_page= */
export const GET = authed(async (ctx) => {
  const url = new URL(ctx.req.url);
  // lookup ringkas untuk dropdown produk
  if (url.searchParams.get('options') === 'true') {
    return ok(await listUomOptions(container().uow, ctx.userId));
  }
  const q = parseQuery(ctx.req, uomListQuery);
  return paged(await listUom(container().uow, ctx.userId, q), q);
});

/** POST /api/v1/master/uom */
export const POST = authed(async (ctx) => {
  const input = await parseBody(ctx, uomCreate);
  return ok(await createUom(container().uow, ctx.userId, input), { status: 201 });
});
