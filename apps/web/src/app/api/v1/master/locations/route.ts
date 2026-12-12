import { createLocation, listLocations } from '@wms/application';
import { locationCreate, locationListQuery } from '@wms/contracts';
import { container } from '@/server/container';
import { authed, ok, paged, parseBody, parseQuery } from '@/server/http';

/** GET /api/v1/master/locations */
export const GET = authed(async (ctx) => {
  const q = parseQuery(ctx.req, locationListQuery);
  return paged(await listLocations(container().uow, ctx.userId, q), q);
});

/** POST /api/v1/master/locations */
export const POST = authed(async (ctx) => {
  const input = await parseBody(ctx, locationCreate);
  return ok(await createLocation(container().uow, ctx.userId, input), { status: 201 });
});
