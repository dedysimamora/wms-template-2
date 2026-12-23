import { createLocation, listBinOptions, listLocations } from '@wms/application';
import { binOptionQuery, locationCreate, locationListQuery } from '@wms/contracts';
import { container } from '@/server/container';
import { authed, ok, paged, parseBody, parseQuery } from '@/server/http';

/** GET /api/v1/master/locations */
export const GET = authed(async (ctx) => {
  // lookup ringkas untuk dropdown bin: ?options=true&warehouse_id=
  if (new URL(ctx.req.url).searchParams.get('options') === 'true') {
    const q = parseQuery(ctx.req, binOptionQuery);
    const bins = await listBinOptions(container().uow, ctx.userId, q);
    return ok(bins.rows, { meta: { total: bins.total } });
  }
  const q = parseQuery(ctx.req, locationListQuery);
  return paged(await listLocations(container().uow, ctx.userId, q), q);
});

/** POST /api/v1/master/locations */
export const POST = authed(async (ctx) => {
  const input = await parseBody(ctx, locationCreate);
  return ok(await createLocation(container().uow, ctx.userId, input), { status: 201 });
});
